(() => {
  const hero = document.querySelector(".home-hero, .country-opening");
  if (
    !hero ||
    hero.closest("[data-static-preview]") ||
    hero.closest(".house-walk")
  )
    return;
  const cover = hero.querySelector("img");
  const heading = hero.querySelector("h1");
  const copy = hero.querySelector("h1 + p");
  if (!cover || !heading || !copy || !cover.src.includes("house-exterior"))
    return;
  const initial = [...heading.childNodes].map((node) => node.cloneNode(true));
  const chapters = [
    ["The house", "house-exterior", initial, copy.textContent],
    [
      "The terrace",
      "terrace",
      ["Lunch in", "the shade."],
      "Pull up a chair under the trees. There’s time for another pot of tea.",
    ],
    [
      "The rooms",
      "guest-room",
      ["Wake to", "the hills."],
      "Open the curtains on the garden and the pine hills beyond.",
    ],
  ];
  const wrap = document.createElement("div");
  wrap.className = "house-walk";
  hero.before(wrap);
  wrap.append(hero);
  hero.classList.add("house-frame");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const rail = document.createElement("div");
  rail.className = "shell walk-rail";
  rail.innerHTML = `<div class="walk-progress" aria-hidden="true"><span>01</span><i></i><span>03</span></div>
    <div class="walk-views" role="group" aria-label="Views of the house"><span class="walk-caption"></span></div>`;
  const views = rail.querySelector(".walk-views");
  const caption = rail.querySelector(".walk-caption");
  const photos = [];
  const controls = [];
  let current = 0;
  let lastScrollStep = 0;
  const base = new URL(".", cover.src);
  const responsive = !!cover.srcset;
  chapters.forEach(([label, name], i) => {
    const img = i ? new Image() : cover;
    if (i) {
      img.alt = "";
      img.decoding = "async";
      if (responsive) {
        const stem = new URL(name, base).href;
        img.srcset =
          stem +
          "-840.webp 840w, " +
          stem +
          "-1200.webp 1200w, " +
          stem +
          ".webp 1536w";
      }
      img.src = new URL(name + ".webp", base).href;
      hero.insertBefore(img, cover);
    }
    img.classList.add("walk-photo");
    img.classList.toggle("is-view", !i);
    photos.push(img);
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", "Show " + label.toLowerCase());
    button.setAttribute("aria-pressed", String(!i));
    const thumb = img.cloneNode();
    thumb.removeAttribute("class");
    thumb.removeAttribute("fetchpriority");
    thumb.alt = "";
    thumb.sizes = "90px";
    button.append(thumb);
    button.addEventListener("click", () => display(i));
    views.append(button);
    controls.push(button);
  });
  hero.append(rail);
  const navigation = document.querySelector(".site-header");
  if (navigation) {
    const sizeHeader = () =>
      wrap.style.setProperty("--walk-top", navigation.offsetHeight + "px");
    sizeHeader();
    new ResizeObserver(sizeHeader).observe(navigation);
  }
  caption.textContent = chapters[0][0];
  function display(index) {
    if (current === index) return;
    const backwards = index < current;
    current = index;
    const [label, , lines, text] = chapters[index];
    caption.textContent = label;
    rail.querySelector(".walk-progress span").textContent = "0" + (index + 1);
    rail.style.setProperty("--step", String(index));
    photos.forEach((image, i) => {
      image.classList.toggle("is-view", i === index);
      controls[i].setAttribute("aria-pressed", String(i === index));
    });
    if (index) {
      const second = document.createElement("em");
      second.textContent = lines[1];
      heading.replaceChildren(lines[0], document.createElement("br"), second);
    } else heading.replaceChildren(...initial);
    copy.textContent = text;
    if (motion.matches) return;
    for (const el of [heading, copy, caption]) {
      el.getAnimations().forEach((a) => a.cancel());
      el.animate(
        [
          {
            opacity: 0,
            transform: "translateY(" + (backwards ? -16 : 18) + "px)",
          },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 620,
          delay: el === copy ? 65 : 0,
          fill: "backwards",
          easing: "cubic-bezier(.2,.76,.26,1)",
        },
      );
    }
  }
  let queued = false;
  function sync() {
    queued = false;
    if (motion.matches) return;
    const distance = wrap.offsetHeight - hero.offsetHeight;
    if (distance <= 0) return;
    const y = -wrap.getBoundingClientRect().top;
    if (y >= -window.innerHeight && y <= distance + hero.offsetHeight) {
      const progress = Math.max(0, Math.min(1, y / distance));
      rail.style.setProperty("--progress", String(progress));
    }
    const step = Math.max(0, Math.min(2, Math.floor((3 * y) / distance)));
    if (step !== lastScrollStep) {
      lastScrollStep = step;
      display(step);
    }
  }
  function schedule() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(sync);
    }
  }
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  motion.addEventListener("change", schedule);
  sync();
})();
