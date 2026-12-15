(() => {
  "use strict";

  const cards = window.MNEMO_CARDS;
  if (!Array.isArray(cards) || !cards.length) return;
  const byId = new Map(cards.map(card => [card.id, card]));
  const sortedIds = cards.map(card => card.id);
  const storageKey = "obraz-cards-v1";
  const $ = id => document.getElementById(id);
  const cardButton = $("flashcard");
  const front = $("card-front");
  const back = $("card-back");
  const image = $("card-image");
  const caption = $("card-caption");
  const picker = $("card-picker");
  const shuffleButton = $("shuffle");
  const stage = $("card-stage");
  const undoButton = $("undo");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const preloadCache = new Map();
  let order = [...sortedIds];
  let index = 0;
  let shuffled = false;
  let flipped = false;
  let hintSeen = false;
  let pointer = null;
  let ignoreClickUntil = 0;
  let resetFrame = 0;
  let pickerPointerStartedOutside = false;
  let ratings = {};
  let reviews = [];
  let attempts = 0;
  let completed = false;
  let grading = false;
  let lastAnswer = null;
  let reviewOnly = false;
  let reviewIds = [];
  const changedAssociations = new Set();

  function validIds(value) {
    return Array.isArray(value) ? [...new Set(value.filter(id => byId.has(id)))] : [];
  }

  function validRatings(value) {
    const result = {};
    if (value && typeof value === "object") {
      for (const [id, rating] of Object.entries(value)) {
        if (byId.has(id) && !changedAssociations.has(id) && ["known", "again"].includes(rating)) result[id] = rating;
      }
    }
    return result;
  }

  function validReset(value) {
    if (!value || !byId.has(value.current)) return null;
    const restoredRatings = validRatings(value.ratings);
    const restoredIds = validIds(value.reviewIds).filter(id => !changedAssociations.has(id));
    const inReview = value.reviewOnly === true && restoredIds.length > 0;
    const active = inReview ? restoredIds : sortedIds;
    return {
      current: inReview && !restoredIds.includes(value.current) ? restoredIds[0] : value.current,
      ratings: restoredRatings,
      reviews: validReviews(value.reviews).filter(item => restoredRatings[item.id] === "again"),
      attempts: Number.isSafeInteger(value.attempts) && value.attempts >= 0 ? value.attempts : 0,
      reviewOnly: inReview, reviewIds: restoredIds,
      completed: value.completed === true && active.every(id => restoredRatings[id] === "known")
    };
  }

  function validReviews(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    return value.filter(item => {
      if (!item || !byId.has(item.id) || seen.has(item.id)
        || !Number.isSafeInteger(item.after) || item.after < 0) return false;
      seen.add(item.id);
      return true;
    }).map(item => ({ id: item.id, after: item.after }));
  }

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && typeof saved === "object") {
      const savedOrder = validIds(saved.order);
      if (saved.shuffled === true && savedOrder.length) {
        const previousIds = new Set(savedOrder);
        order = [...savedOrder, ...sortedIds.filter(id => !previousIds.has(id))];
        shuffled = true;
      }
      const savedIndex = order.indexOf(saved.current);
      if (savedIndex >= 0) index = savedIndex;
      hintSeen = saved.hintSeen === true;
      const previousVersions = saved.cardVersions && typeof saved.cardVersions === "object" ? saved.cardVersions : {};
      for (const card of cards) {
        if ((previousVersions[card.id] || 1) !== (card.revision || 1)) changedAssociations.add(card.id);
      }
      ratings = validRatings(saved.ratings);
      attempts = Number.isSafeInteger(saved.attempts) && saved.attempts >= 0 ? saved.attempts : 0;
      reviews = validReviews(saved.reviews).filter(item => ratings[item.id] === "again");
      reviewIds = validIds(saved.reviewIds).filter(id => !changedAssociations.has(id));
      reviewOnly = saved.reviewOnly === true && reviewIds.length > 0;
      if (reviewOnly && !reviewIds.includes(order[index])) index = order.indexOf(reviewIds[0]);
      completed = saved.completed === true && knownCount() === studyIds().length;
      const undo = saved.lastAnswer;
      if (undo?.kind === "reset" && validReset(undo.state)) {
        lastAnswer = { kind: "reset", state: validReset(undo.state) };
      } else if (undo && byId.has(undo.id) && !changedAssociations.has(undo.id)
        && [null, "known", "again"].includes(undo.previousRating)
        && Number.isSafeInteger(undo.attempts) && undo.attempts >= 0) {
        lastAnswer = {
          id: undo.id, previousRating: undo.previousRating,
          reviews: validReviews(undo.reviews).filter(item => !changedAssociations.has(item.id)), attempts: undo.attempts
        };
      }
      if (saved.completed === true && !completed) {
        const next = nextToStudy();
        if (next >= 0) index = next;
      }
    }
  } catch {
    // Study still works when browser storage is unavailable.
  }
  changedAssociations.clear();

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        current: order[index], order, shuffled, hintSeen,
        ratings, reviews, attempts, completed, lastAnswer, reviewOnly, reviewIds,
        cardVersions: Object.fromEntries(cards.map(card => [card.id, card.revision || 1]))
      }));
    } catch {
      // Private browsing and storage limits do not block the cards.
    }
  }

  function current() {
    return byId.get(order[index]);
  }

  function studyIds() {
    return reviewOnly ? reviewIds : sortedIds;
  }

  function knownCount() {
    return studyIds().filter(id => ratings[id] === "known").length;
  }

  function updateControls() {
    $("previous").disabled = completed || grading;
    $("next").disabled = completed || grading;
    shuffleButton.disabled = completed || grading;
    $("open-picker").disabled = grading;
    undoButton.hidden = !lastAnswer;
    undoButton.disabled = grading;
    undoButton.setAttribute("aria-label", lastAnswer?.kind === "reset"
      ? "Qaytadan boshlashni bekor qilish" : "Oxirgi javobni bekor qilish");
    cardButton.disabled = grading;
    cardButton.setAttribute("aria-busy", String(grading));
    $("reset-study").disabled = grading;
    const difficult = Object.values(ratings).filter(rating => rating === "again").length;
    $("review-missed").disabled = grading || (!reviewOnly && difficult === 0);
    $("review-missed").dataset.active = String(reviewOnly);
    $("review-text").textContent = reviewOnly ? "Barchasi" : "Qiynalganlar";
    $("review-count").textContent = String(difficult);
    $("review-count").hidden = reviewOnly || difficult === 0;
    $("review-missed").setAttribute("aria-label", reviewOnly
      ? "Barcha kartochkalarga qaytish"
      : "Qiynalgan " + difficult + " ta kartochkani qaytarish");
  }

  function updateFace() {
    const card = current();
    if (completed) {
      flipped = false;
      cardButton.classList.remove("is-flipped");
      cardButton.classList.add("is-complete");
      cardButton.setAttribute("aria-pressed", "false");
      cardButton.setAttribute("aria-label", studyIds().length + " ta kartochka topildi. "
        + (reviewOnly ? "Barchasiga qaytish" : "Qaytadan boshlash"));
      front.setAttribute("aria-hidden", "false");
      back.setAttribute("aria-hidden", "true");
      caption.textContent = reviewOnly ? "Barchasiga qaytish" : "Qaytadan boshlash";
      caption.classList.add("is-answer");
      return;
    }
    cardButton.classList.remove("is-complete");
    cardButton.classList.toggle("is-flipped", flipped);
    cardButton.setAttribute("aria-pressed", String(flipped));
    front.setAttribute("aria-hidden", String(flipped));
    back.setAttribute("aria-hidden", String(!flipped));
    cardButton.setAttribute("aria-label", flipped
      ? card.id + " — " + card.label + ". Son tomoniga qaytish"
      : card.id + ". Obrazni ko‘rish");
    caption.textContent = flipped ? card.label : (hintSeen ? "← Qiynaldim · Bildim →" : "Bosib aylantiring");
    caption.classList.toggle("is-answer", flipped);
  }

  function preload(id) {
    const card = byId.get(id);
    if (!card || preloadCache.has(id)) return;
    const nextImage = new Image();
    nextImage.decoding = "async";
    nextImage.src = card.image;
    preloadCache.set(id, nextImage);
    if (preloadCache.size > 12) {
      preloadCache.delete(preloadCache.keys().next().value);
    }
  }

  function updatePicker() {
    $("picker-title").textContent = reviewOnly ? "Qiynalganlar" : "Son tanlang";
    for (const button of $("number-grid").children) {
      button.hidden = reviewOnly && !reviewIds.includes(button.dataset.id);
      const selected = button.dataset.id === order[index];
      button.setAttribute("aria-current", String(selected));
      const rating = ratings[button.dataset.id] || "";
      button.dataset.rating = rating;
      button.setAttribute("aria-label", button.dataset.id + "-kartochka"
        + (rating ? ". " + (rating === "known" ? "Bildim" : "Qiynaldim") : ""));
      button.tabIndex = 0;
    }
  }

  function render(animate = false, direction = 1) {
    const card = current();
    flipped = false;
    cancelAnimationFrame(resetFrame);
    cardButton.classList.add("is-resetting");
    updateFace();
    $("card-number").textContent = completed ? "✓" : card.id;
    if (image.getAttribute("src") !== card.image) {
      back.classList.remove("is-loaded");
      $("image-error").hidden = true;
      image.alt = card.label;
      image.src = card.image;
    }
    const known = knownCount();
    const total = studyIds().length;
    $("counter").innerHTML = known + " <span>/ " + total + "</span>";
    $("counter").setAttribute("aria-label", known + " / " + total
      + (reviewOnly ? " qiynalgan kartochka topildi" : " kartochka topildi"));
    $("progress").style.width = (known / total * 100) + "%";
    shuffleButton.setAttribute("aria-pressed", String(shuffled));
    updatePicker();
    updateControls();
    resetFrame = requestAnimationFrame(() => {
      resetFrame = requestAnimationFrame(() => cardButton.classList.remove("is-resetting"));
    });
    if (animate && !reducedMotion.matches && typeof $("card-stage").animate === "function") {
      $("card-stage").getAnimations().forEach(animation => animation.cancel());
      $("card-stage").animate([
        { opacity: .55, transform: "translateX(" + (direction * 9) + "px)" },
        { opacity: 1, transform: "translateX(0)" }
      ], { duration: 180, easing: "ease-out" });
    }
    $("announcement").textContent = completed
      ? total + " ta kartochka topildi. " + (reviewOnly ? "Barchasiga qaytish mumkin." : "Qaytadan boshlash mumkin.")
      : card.id + ". " + known + " / " + total + " topildi";
    preload(order[(index + 1) % order.length]);
    preload(order[(index - 1 + order.length) % order.length]);
    save();
  }

  function flip() {
    if (grading) return;
    if (completed) {
      if (reviewOnly) toggleReview();
      else resetStudy();
      return;
    }
    hintSeen = true;
    flipped = !flipped;
    updateFace();
    $("announcement").textContent = flipped ? current().label : current().id;
    save();
  }

  function resetStudy() {
    if (grading) return;
    lastAnswer = {
      kind: "reset",
      state: {
        current: order[index], ratings: { ...ratings },
        reviews: reviews.map(item => ({ ...item })), attempts,
        reviewOnly, reviewIds: [...reviewIds], completed
      }
    };
    ratings = {};
    reviews = [];
    attempts = 0;
    reviewOnly = false;
    reviewIds = [];
    completed = false;
    index = 0;
    pointer = null;
    ignoreClickUntil = 0;
    clearSwipe();
    render();
    $("announcement").textContent = "Mashq qaytadan boshlandi. Bekor qilish mumkin.";
  }

  function toggleReview() {
    if (grading) return;
    if (reviewOnly) {
      reviewOnly = false;
      reviewIds = [];
      const next = nextToStudy();
      completed = next < 0;
      if (!completed) index = next;
    } else {
      const difficult = order.filter(id => ratings[id] === "again");
      if (!difficult.length) return;
      reviewOnly = true;
      reviewIds = difficult;
      completed = false;
      index = order.indexOf(difficult[0]);
    }
    hintSeen = true;
    pointer = null;
    ignoreClickUntil = 0;
    clearSwipe();
    render();
  }

  function nextToStudy() {
    const active = new Set(studyIds());
    const due = reviews.filter(item => item.after <= attempts
      && active.has(item.id) && ratings[item.id] !== "known" && item.id !== order[index])
      .sort((a, b) => a.after - b.after);
    if (due.length) return order.indexOf(due[0].id);
    for (let step = 1; step <= order.length; step++) {
      const candidate = (index + step) % order.length;
      const id = order[candidate];
      if (active.has(id) && ratings[id] !== "known" && !reviews.some(item => item.id === id && item.after > attempts)) {
        return candidate;
      }
    }
    // If only difficult cards remain, repeat them without an empty waiting state.
    for (let step = 1; step <= order.length; step++) {
      const candidate = (index + step) % order.length;
      if (active.has(order[candidate]) && ratings[order[candidate]] !== "known") return candidate;
    }
    return -1;
  }

  function clearSwipe() {
    stage.classList.remove("is-dragging");
    stage.removeAttribute("data-swipe");
    stage.style.removeProperty("--swipe-x");
    stage.style.removeProperty("--swipe-rotation");
    stage.style.removeProperty("--swipe-alpha");
  }

  async function gradeAnswer(rating, offset = 0) {
    if (grading || completed) return;
    grading = true;
    hintSeen = true;
    if (!offset) ignoreClickUntil = 0;
    const id = order[index];
    lastAnswer = {
      id, previousRating: ratings[id] || null,
      reviews: reviews.map(item => ({ ...item })), attempts
    };
    attempts++;
    ratings[id] = rating;
    reviews = reviews.filter(item => item.id !== id);
    if (rating === "again") reviews.push({ id, after: attempts + 4 });
    updateControls();
    const direction = rating === "known" ? 1 : -1;
    stage.dataset.swipe = rating;
    stage.style.setProperty("--swipe-alpha", "1");
    stage.getAnimations().forEach(animation => animation.cancel());
    if (!reducedMotion.matches && typeof stage.animate === "function") {
      const exit = stage.animate([
        { transform: "translateX(" + offset + "px) rotate(" + Math.max(-8, Math.min(8, offset / 16)) + "deg)", opacity: 1 },
        { transform: "translateX(" + (direction * Math.max(stage.offsetWidth, 360)) + "px) rotate(" + (direction * 12) + "deg)", opacity: 0 }
      ], { duration: 180, easing: "ease-in", fill: "forwards" });
      try { await exit.finished; } catch { /* Interrupted animation still records the answer. */ }
      exit.cancel();
    }
    const next = nextToStudy();
    completed = next < 0;
    if (!completed) index = next;
    grading = false;
    clearSwipe();
    render(true, direction);
    $("announcement").textContent = (rating === "known" ? "Bildim. " : "Qiynaldim. Yana takrorlanadi. ")
      + (completed ? studyIds().length + " ta kartochka topildi." : "Keyingi son " + current().id);
  }

  function undoAnswer() {
    if (!lastAnswer || grading) return;
    ignoreClickUntil = 0;
    const previous = lastAnswer;
    if (previous.kind === "reset") {
      const restored = previous.state;
      ratings = { ...restored.ratings };
      reviews = restored.reviews.map(item => ({ ...item }));
      attempts = restored.attempts;
      reviewOnly = restored.reviewOnly;
      reviewIds = [...restored.reviewIds];
      completed = restored.completed;
      index = order.indexOf(restored.current);
      lastAnswer = null;
      clearSwipe();
      render();
      $("announcement").textContent = "Oldingi mashq va natijalar tiklandi.";
      return;
    }
    if (previous.previousRating) ratings[previous.id] = previous.previousRating;
    else delete ratings[previous.id];
    reviews = previous.reviews.map(item => ({ ...item }));
    attempts = previous.attempts;
    if (reviewOnly && !reviewIds.includes(previous.id)) {
      reviewOnly = false;
      reviewIds = [];
    }
    index = order.indexOf(previous.id);
    completed = false;
    lastAnswer = null;
    clearSwipe();
    render();
    $("announcement").textContent = previous.id + ". Oxirgi javob bekor qilindi.";
  }

  function shuffleDeck() {
    if (grading || completed) return;
    const id = order[index];
    shuffled = !shuffled;
    if (shuffled) {
      const others = sortedIds.filter(value => value !== id);
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      order = [id, ...others];
      index = 0;
    } else {
      order = [...sortedIds];
      index = order.indexOf(id);
    }
    render();
  }

  function closePicker() {
    picker.close();
    document.body.classList.remove("picker-open");
  }

  for (const card of cards) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "number-choice";
    button.dataset.id = card.id;
    button.textContent = card.id;
    button.setAttribute("aria-label", card.id + "-kartochka");
    button.addEventListener("click", () => {
      if (grading) return;
      index = order.indexOf(card.id);
      completed = false;
      hintSeen = true;
      render();
      closePicker();
      cardButton.focus({ preventScroll: true });
    });
    $("number-grid").append(button);
  }

  image.addEventListener("load", () => {
    back.classList.add("is-loaded");
    $("image-error").hidden = true;
  });
  image.addEventListener("error", () => {
    back.classList.remove("is-loaded");
    $("image-error").hidden = false;
  });

  cardButton.addEventListener("click", () => {
    if (performance.now() < ignoreClickUntil) return;
    flip();
  });
  cardButton.addEventListener("pointerdown", event => {
    if (grading || completed || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    stage.getAnimations().forEach(animation => animation.cancel());
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
    try { cardButton.setPointerCapture(event.pointerId); } catch { /* Older browsers use implicit touch capture. */ }
  });
  cardButton.addEventListener("pointermove", event => {
    if (!pointer || pointer.id !== event.pointerId || grading) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) pointer.dragging = true;
    if (!pointer.dragging) return;
    const threshold = Math.max(48, stage.offsetWidth * .22);
    stage.classList.add("is-dragging");
    stage.dataset.swipe = dx > 0 ? "known" : "again";
    stage.style.setProperty("--swipe-x", (dx * .8) + "px");
    stage.style.setProperty("--swipe-rotation", Math.max(-8, Math.min(8, dx / 20)) + "deg");
    stage.style.setProperty("--swipe-alpha", String(Math.min(1, Math.abs(dx) / threshold)));
  });
  cardButton.addEventListener("pointerup", event => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    const dragging = pointer.dragging;
    pointer = null;
    if (Math.abs(dx) > Math.max(48, stage.offsetWidth * .22) && Math.abs(dx) > Math.abs(dy) * 1.3) {
      ignoreClickUntil = performance.now() + 400;
      gradeAnswer(dx > 0 ? "known" : "again", dx * .8);
    } else {
      if (dragging || Math.hypot(dx, dy) > 12) ignoreClickUntil = performance.now() + 350;
      clearSwipe();
    }
  });
  cardButton.addEventListener("pointercancel", () => {
    if (pointer) ignoreClickUntil = performance.now() + 350;
    pointer = null;
    if (!grading) clearSwipe();
  });
  $("previous").addEventListener("click", () => { gradeAnswer("again"); });
  $("next").addEventListener("click", () => { gradeAnswer("known"); });
  undoButton.addEventListener("click", undoAnswer);
  $("reset-study").addEventListener("click", resetStudy);
  $("review-missed").addEventListener("click", toggleReview);
  shuffleButton.addEventListener("click", shuffleDeck);

  $("open-picker").addEventListener("click", () => {
    updatePicker();
    picker.showModal();
    document.body.classList.add("picker-open");
    const selected = $("number-grid").querySelector('[aria-current="true"]');
    selected.focus({ preventScroll: true });
    selected.scrollIntoView({ block: "nearest" });
  });
  $("close-picker").addEventListener("click", closePicker);
  picker.addEventListener("close", () => document.body.classList.remove("picker-open"));
  picker.addEventListener("pointerdown", event => {
    const box = picker.getBoundingClientRect();
    pickerPointerStartedOutside = event.clientX < box.left || event.clientX > box.right
      || event.clientY < box.top || event.clientY > box.bottom;
  });
  picker.addEventListener("click", event => {
    const box = picker.getBoundingClientRect();
    const endedOutside = event.clientX < box.left || event.clientX > box.right
      || event.clientY < box.top || event.clientY > box.bottom;
    if (event.target === picker && pickerPointerStartedOutside && endedOutside) closePicker();
    pickerPointerStartedOutside = false;
  });
  document.addEventListener("keydown", event => {
    if (picker.open || grading || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      gradeAnswer("known");
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      gradeAnswer("again");
    } else if (event.code === "Space" && !event.target.closest("button")) {
      event.preventDefault();
      flip();
    }
  });

  render();
})();
