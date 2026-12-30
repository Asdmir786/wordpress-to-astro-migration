(() => {
  const hero = document.querySelector(".country-opening");
  if (!hero || hero.closest("[data-static-preview], .house-walk")) return;
  const cover = hero.querySelector("img");
  const heading = hero.querySelector("h1");
  const copy = hero.querySelector("h1 + p");
  if (!cover || !heading || !copy || !cover.src.includes("house-exterior")) return;

  const title = heading.textContent.trim();
  const chapters = [
    {
      label: "Arrival", photo: "house-exterior", time: "2 pm",
      title: title === "A house to share." ? ["A house", "to share."] : [title],
      text: copy.textContent,
      drawing: "M3 23h34M7 23V12L17 4l10 8v11M4 14 17 3l13 11M23 7h10l4 6H27m7 0v10m-20 0v-8h6v8M17 9v2",
    },
    {
      label: "Tea", photo: "terrace", time: "4 pm",
      title: ["Tea under", "the trees."],
      text: "Leave your bags upstairs. There’s a seat in the shade and a pot of tea on the terrace.",
      drawing: "M5 23h29M8 11h21c0 7-4 10-8 12h-5c-5-2-8-5-8-12Zm21 1c9-4 8 7-3 7M15 8c4-3-4-3 0-7M22 8c4-3-4-3 0-7",
    },
    {
      label: "Dinner", photo: "house-table", time: "7 pm",
      title: ["One long", "table."],
      text: "As the light fades, we bring out supper in dishes made to pass from hand to hand.",
      drawing: "M2 23h36M6 20h28M8 20a12 12 0 0 1 24 0M20 8V5m-2 0h4M6 5l3 3m25-3-3 3M20 0v2",
    },
    {
      label: "Morning", photo: "guest-room", time: "8 am",
      title: ["Wake to", "the hills."],
      text: "Draw back the curtains. The first light catches the pines before it reaches your room.",
      drawing: "M2 19h36M10 19a10 10 0 0 1 20 0M20 1v4M8 6l3 3m21-3-3 3M3 13l4 1m30-1-4 1M9 23h22m-17 3h12",
    },
  ];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const wrap = document.createElement("div");
  wrap.className = "house-walk";
  hero.before(wrap);
  wrap.append(hero);
  hero.classList.add("house-frame");
  const rail = document.createElement("div");
  rail.className = "shell walk-rail";
  // Two contour lines meet the four illustrated stops at their baselines.
  const ridge = "M0 38Q38 30 65 37T150 41C224 40 221 17 280 24S364 53 450 41S539 25 622 39S692 41 750 41S842 13 904 25S988 44 1050 41S1130 22 1200 31";
  rail.innerHTML = `
    <svg class="walk-ridge" viewBox="0 0 1200 60" preserveAspectRatio="none" fill="none" stroke="currentColor" aria-hidden="true">
      <path opacity=".44" d="M0 32C87 22 96 53 202 40S345 30 423 42S567 38 629 33S744 52 825 37S952 39 1037 45S1135 30 1200 39"/>
      <path opacity=".52" d="${ridge}"/>
      <path class="walk-trail" pathLength="1" d="${ridge}"/>
    </svg>
    <div class="walk-views" role="group" aria-label="A day at Sablefern"></div>`;
  const views = rail.querySelector(".walk-views");
  const base = new URL(".", cover.src);
  const photos = [];
  const buttons = [];
  let current = -1;
  chapters.forEach(({label, photo, time, drawing}, i) => {
    const img = i ? new Image() : cover;
    if (i) {
      img.alt = "";
      img.decoding = "async";
      const stem = new URL(photo, base).href;
      img.srcset = stem + "-840.webp 840w, " + stem + "-1200.webp 1200w, " + stem + ".webp 1536w";
      img.src = stem + ".webp";
      hero.insertBefore(img, cover);
    }
    img.classList.add("walk-photo");
    photos.push(img);
    const button = document.createElement("button");
    button.type = "button";
    button.innerHTML = `<svg viewBox="0 0 40 28" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" aria-hidden="true"><path d="${drawing}"/></svg>
      <span>${label}</span> <small>${time}</small>`;
    button.addEventListener("click", () => {
      const distance = wrap.offsetHeight - hero.offsetHeight;
      if (distance > 0 && !motion.matches) {
        const top = wrap.getBoundingClientRect().top + scrollY - headerHeight;
        window.scrollTo({top: top + distance * i / (chapters.length - 1), behavior: "instant"});
      }
      display(i);
    });
    views.append(button);
    buttons.push(button);
  });
  hero.append(rail);
  const navigation = document.querySelector(".site-header");
  let headerHeight = 0;
  if (navigation) {
    const sizeHeader = () => {
      headerHeight = navigation.offsetHeight;
      wrap.style.setProperty("--walk-top", headerHeight + "px");
      schedule();
    };
    new ResizeObserver(sizeHeader).observe(navigation);
    headerHeight = navigation.offsetHeight;
    wrap.style.setProperty("--walk-top", headerHeight + "px");
  }

  function display(index) {
    if (current === index) return;
    const previous = current;
    current = index;
    const {title, text} = chapters[index];
    hero.dataset.scene = String(index);
    rail.style.setProperty("--stop", String((index + 0.5) / chapters.length));
    photos.forEach((image, i) => {
      image.classList.toggle("is-view", i === index);
      image.setAttribute("aria-hidden", String(i !== index));
      buttons[i].setAttribute("aria-pressed", String(i === index));
    });
    heading.replaceChildren(title[0]);
    if (title[1]) {
      const emphasis = document.createElement("em");
      emphasis.textContent = title[1];
      heading.append(" ", emphasis);
    }
    copy.textContent = text;
    if (motion.matches || previous < 0) return;
    for (const el of [heading, copy]) {
      el.getAnimations().forEach(a => a.cancel());
      el.animate(
        [{opacity: 0, transform: "translateY(" + (index < previous ? -16 : 22) + "px)"},
         {opacity: 1, transform: "none"}],
        {duration: 540, delay: el === copy ? 65 : 0, fill: "backwards", easing: "cubic-bezier(.2,.76,.26,1)"},
      );
    }
  }

  let queued = false;
  function sync() {
    queued = false;
    const distance = wrap.offsetHeight - hero.offsetHeight;
    if (motion.matches || distance <= 0) return;
    const y = headerHeight - wrap.getBoundingClientRect().top;
    const progress = Math.max(0, Math.min(1, y / distance));
    display(Math.round((chapters.length - 1) * progress));
  }
  function schedule() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(sync);
    }
  }
  window.addEventListener("scroll", schedule, {passive: true});
  window.addEventListener("resize", schedule);
  motion.addEventListener("change", schedule);
  display(0);
  sync();
})();
