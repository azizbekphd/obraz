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

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && typeof saved === "object") {
      const validOrder = Array.isArray(saved.order)
        && saved.order.length === cards.length
        && new Set(saved.order).size === cards.length
        && saved.order.every(id => byId.has(id));
      if (saved.shuffled === true && validOrder) {
        order = saved.order;
        shuffled = true;
      }
      const savedIndex = order.indexOf(saved.current);
      if (savedIndex >= 0) index = savedIndex;
      hintSeen = saved.hintSeen === true;
    }
  } catch {
    // Study still works when browser storage is unavailable.
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        current: order[index], order, shuffled, hintSeen
      }));
    } catch {
      // Private browsing and storage limits do not block the cards.
    }
  }

  function current() {
    return byId.get(order[index]);
  }

  function updateFace() {
    const card = current();
    cardButton.classList.toggle("is-flipped", flipped);
    cardButton.setAttribute("aria-pressed", String(flipped));
    front.setAttribute("aria-hidden", String(flipped));
    back.setAttribute("aria-hidden", String(!flipped));
    cardButton.setAttribute("aria-label", flipped
      ? card.id + " — " + card.label + ". Son tomoniga qaytish"
      : card.id + ". Obrazni ko‘rish");
    caption.textContent = flipped ? card.label : (hintSeen ? "" : "Bosib aylantiring");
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
    for (const button of $("number-grid").children) {
      const selected = button.dataset.id === order[index];
      button.setAttribute("aria-current", String(selected));
      button.tabIndex = 0;
    }
  }

  function render(animate = false, direction = 1) {
    const card = current();
    flipped = false;
    cancelAnimationFrame(resetFrame);
    cardButton.classList.add("is-resetting");
    updateFace();
    $("card-number").textContent = card.id;
    if (image.getAttribute("src") !== card.image) {
      back.classList.remove("is-loaded");
      $("image-error").hidden = true;
      image.alt = card.label;
      image.src = card.image;
    }
    $("counter").innerHTML = (index + 1) + " <span>/ " + cards.length + "</span>";
    $("counter").setAttribute("aria-label", (index + 1) + " / " + cards.length + " kartochka");
    $("progress").style.width = ((index + 1) / cards.length * 100) + "%";
    shuffleButton.setAttribute("aria-pressed", String(shuffled));
    updatePicker();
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
    $("announcement").textContent = card.id + ". " + (index + 1) + " / " + cards.length;
    preload(order[(index + 1) % order.length]);
    preload(order[(index - 1 + order.length) % order.length]);
    save();
  }

  function flip() {
    hintSeen = true;
    flipped = !flipped;
    updateFace();
    $("announcement").textContent = flipped ? current().label : current().id;
    save();
  }

  function navigate(direction) {
    hintSeen = true;
    index = (index + direction + order.length) % order.length;
    render(true, direction);
  }

  function shuffleDeck() {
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
      index = order.indexOf(card.id);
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
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  cardButton.addEventListener("pointerup", event => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    pointer = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      ignoreClickUntil = performance.now() + 400;
      navigate(dx < 0 ? 1 : -1);
    }
  });
  cardButton.addEventListener("pointercancel", () => { pointer = null; });
  $("previous").addEventListener("click", () => navigate(-1));
  $("next").addEventListener("click", () => navigate(1));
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
    if (picker.open || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      navigate(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      navigate(-1);
    } else if (event.code === "Space" && !event.target.closest("button")) {
      event.preventDefault();
      flip();
    }
  });

  render();
})();
