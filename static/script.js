(() => {
  "use strict";

  const API_URL = "/api/travel";
  const STORE_KEY = "roamio_state_v1";
  const REQUEST_TIMEOUT_MS = 150000;
  const STEP_DELAY_MS = 6000;

  const $ = (id) => document.getElementById(id);
  const views = {
    plan: $("planView"),
    loading: $("loadingView"),
    result: $("resultView"),
  };
  const form = $("tripForm");
  const formError = $("formError");
  const submitBtn = $("submitBtn");
  const newTripBtn = $("newTripBtn");

  let state = { threadId: null, trip: null, answer: "" };
  let controller = null;
  let progressTimer = null;

  /* ---------- Storage ---------- */

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) state = Object.assign(state, JSON.parse(raw));
    } catch (_) {}
  }

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function clearState() {
    state = { threadId: null, trip: null, answer: "" };
    try {
      localStorage.removeItem(STORE_KEY);
    } catch (_) {}
  }

  /* ---------- Helpers ---------- */

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function show(name) {
    Object.entries(views).forEach(([key, node]) =>
      node.classList.toggle("hidden", key !== name),
    );
    newTripBtn.classList.toggle("hidden", name === "plan");
    window.scrollTo({ top: 0 });
    const focusTarget = {
      plan: $("planTitle"),
      loading: $("loadingTitle"),
      result: $("resultTitle"),
    }[name];
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  }

  function toISO(date) {
    const off = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - off).toISOString().slice(0, 10);
  }

  function addDays(isoDate, days) {
    const d = new Date(isoDate + "T00:00:00");
    d.setDate(d.getDate() + days);
    return toISO(d);
  }

  function dayCount(start, end) {
    const ms = new Date(end + "T00:00:00") - new Date(start + "T00:00:00");
    return Math.round(ms / 86400000) + 1;
  }

  function prettyDate(iso) {
    return new Date(iso + "T00:00:00").toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function formatMoney(currency, amount) {
    return currency + Number(amount).toLocaleString("en-IN");
  }

  /* ---------- Form ---------- */

  const today = toISO(new Date());
  $("startDate").min = today;
  $("endDate").min = today;

  $("startDate").addEventListener("change", () => {
    const start = $("startDate").value;
    if (!start) return;
    $("endDate").min = start;
    if (!$("endDate").value || $("endDate").value < start)
      $("endDate").value = addDays(start, 3);
  });

  $("styleChips").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    chip.setAttribute(
      "aria-pressed",
      chip.getAttribute("aria-pressed") === "true" ? "false" : "true",
    );
  });

  function selectedStyles() {
    return [
      ...document.querySelectorAll("#styleChips .chip[aria-pressed='true']"),
    ].map((c) => c.textContent.trim());
  }

  function setStyles(list) {
    document.querySelectorAll("#styleChips .chip").forEach((c) => {
      c.setAttribute(
        "aria-pressed",
        list.includes(c.textContent.trim()) ? "true" : "false",
      );
    });
  }

  function fillForm(trip) {
    $("origin").value = trip.origin || "";
    $("destination").value = trip.destination || "";
    $("startDate").value = trip.start || "";
    $("endDate").value = trip.end || "";
    $("travelers").value = trip.travelers || 2;
    $("currency").value = trip.currency || "₹";
    $("budget").value = trip.budget || "";
    $("notes").value = trip.notes || "";
    setStyles(trip.styles || []);
  }

  $("ideaRow").addEventListener("click", (e) => {
    const btn = e.target.closest(".idea");
    if (!btn) return;
    const start = addDays(today, 30);
    const days = parseInt(btn.dataset.days, 10);
    fillForm({
      origin: btn.dataset.from,
      destination: btn.dataset.to,
      start,
      end: addDays(start, days - 1),
      travelers: parseInt(btn.dataset.travelers, 10),
      currency: "₹",
      budget: btn.dataset.budget,
      styles: btn.dataset.styles.split(","),
    });
    $("endDate").min = start;
    $("submitBtn").focus();
  });

  function readTrip() {
    return {
      origin: $("origin").value.trim(),
      destination: $("destination").value.trim(),
      start: $("startDate").value,
      end: $("endDate").value,
      travelers: parseInt($("travelers").value, 10),
      currency: $("currency").value,
      budget: $("budget").value.trim(),
      styles: selectedStyles(),
      notes: $("notes").value.trim(),
    };
  }

  function validate(trip) {
    const problems = [];
    const bad = [];
    if (!trip.origin) {
      problems.push("where you're leaving from");
      bad.push("origin");
    }
    if (!trip.destination) {
      problems.push("where you're going");
      bad.push("destination");
    }
    if (!trip.start) {
      problems.push("your departure date");
      bad.push("startDate");
    }
    if (!trip.end) {
      problems.push("your return date");
      bad.push("endDate");
    }
    if (trip.start && trip.end && trip.end < trip.start) {
      problems.push("a return date that is on or after your departure date");
      bad.push("endDate");
    }
    if (trip.start && trip.start < today) {
      problems.push("a departure date that isn't in the past");
      bad.push("startDate");
    }
    if (!(trip.travelers >= 1 && trip.travelers <= 20)) {
      problems.push("between 1 and 20 travelers");
      bad.push("travelers");
    }
    if (
      trip.start &&
      trip.end &&
      trip.end >= trip.start &&
      dayCount(trip.start, trip.end) > 30
    ) {
      problems.push("a trip of 30 days or fewer");
      bad.push("endDate");
    }
    ["origin", "destination", "startDate", "endDate", "travelers"].forEach(
      (id) =>
        $(id).setAttribute("aria-invalid", bad.includes(id) ? "true" : "false"),
    );
    return problems;
  }

  function showFormError(message) {
    formError.textContent = message;
    formError.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function buildPrompt(t) {
    const days = dayCount(t.start, t.end);
    const people =
      t.travelers === 1 ? "1 traveler" : `${t.travelers} travelers`;
    let msg =
      `Plan a ${days}-day trip from ${t.origin} to ${t.destination}, ` +
      `departing ${prettyDate(t.start)} and returning ${prettyDate(t.end)}, for ${people}.`;
    if (t.budget) msg += ` Total budget: ${formatMoney(t.currency, t.budget)}.`;
    if (t.styles.length) msg += ` Trip style: ${t.styles.join(", ")}.`;
    if (t.notes) msg += ` Also note: ${t.notes}`;
    return msg;
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    formError.classList.add("hidden");
    const trip = readTrip();
    const problems = validate(trip);
    if (problems.length) {
      showFormError("Please add " + problems.join(", ") + ".");
      return;
    }
    planTrip(trip);
  });

  /* ---------- Loading view ---------- */

  function startProgress(trip) {
    $("loadingDest").textContent = trip.destination;
    const steps = [
      `Finding flights from ${trip.origin} to ${trip.destination}`,
      `Comparing hotels in ${trip.destination}`,
      "Planning your days",
      "Putting your trip together",
    ];
    const list = $("progress");
    list.innerHTML = "";
    const items = steps.map((label) => {
      const li = el("li");
      li.append(el("span", "dot"), el("span", "", label));
      list.appendChild(li);
      return li;
    });
    let i = 0;
    items[0].classList.add("active");
    clearInterval(progressTimer);
    progressTimer = setInterval(() => {
      if (i >= items.length - 1) return;
      items[i].classList.replace("active", "done");
      i += 1;
      items[i].classList.add("active");
    }, STEP_DELAY_MS);
  }

  function stopProgress() {
    clearInterval(progressTimer);
    progressTimer = null;
  }

  $("cancelBtn").addEventListener("click", () => {
    if (controller) controller.abort("cancelled");
  });

  /* ---------- Request ---------- */

  async function planTrip(trip) {
    const message = buildPrompt(trip);
    submitBtn.disabled = true;
    startProgress(trip);
    show("loading");

    controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort("timeout"),
      REQUEST_TIMEOUT_MS,
    );

    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, thread_id: state.threadId }),
        signal: controller.signal,
      });

      let data = null;
      try {
        data = await res.json();
      } catch (_) {}

      if (!res.ok || !data || !data.success || !data.answer) {
        const err = new Error("server");
        err.status = res.status;
        throw err;
      }

      state = {
        threadId: data.thread_id || state.threadId,
        trip,
        answer: data.answer,
      };
      saveState();
      renderResult(trip, data.answer);
      show("result");
    } catch (err) {
      const reason = controller.signal.reason;
      show("plan");
      if (reason === "cancelled") {
        // The person cancelled, so there is nothing to report.
      } else if (reason === "timeout") {
        showFormError(
          "Planning is taking longer than usual. Please try again.",
        );
      } else if (err instanceof TypeError) {
        showFormError(
          "We couldn't connect. Check your internet connection and try again.",
        );
      } else if (err.status === 400) {
        showFormError(
          "Something in your trip details didn't look right. Please check them and try again.",
        );
      } else {
        showFormError(
          "We couldn't put your plan together just now. Please try again in a moment.",
        );
      }
    } finally {
      clearTimeout(timeout);
      stopProgress();
      submitBtn.disabled = false;
      controller = null;
    }
  }

  /* ---------- Result ---------- */

  function renderMarkdown(text) {
    if (!window.marked || !window.DOMPurify) {
      return el("pre", "", text).outerHTML;
    }
    const clean = DOMPurify.sanitize(marked.parse(text || "", { gfm: true }), {
      USE_PROFILES: { html: true },
    });
    const wrap = document.createElement("div");
    wrap.innerHTML = clean;
    wrap.querySelectorAll("table").forEach((table) => {
      const scroll = el("div", "table-scroll");
      table.parentNode.insertBefore(scroll, table);
      scroll.appendChild(table);
    });
    wrap.querySelectorAll("a").forEach((a) => {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    });
    return wrap.innerHTML;
  }

  // Splits the reply into sections at its main heading level so each one can be its own card.
  function splitSections(markdown) {
    const lines = markdown.split("\n");
    const headingRe = /^(#{1,3})\s+(.+?)\s*#*\s*$/;
    const counts = { 1: 0, 2: 0, 3: 0 };
    let inFence = false;
    lines.forEach((line) => {
      if (/^```/.test(line)) inFence = !inFence;
      const m = !inFence && line.match(headingRe);
      if (m) counts[m[1].length] += 1;
    });
    const level = [1, 2, 3].find((l) => counts[l] >= 3);
    if (!level) return [{ title: "", body: markdown }];

    const sections = [];
    let current = { title: "", body: [] };
    inFence = false;
    lines.forEach((line) => {
      if (/^```/.test(line)) inFence = !inFence;
      const m = !inFence && line.match(headingRe);
      if (m && m[1].length === level) {
        sections.push(current);
        current = {
          title: m[2]
            .replace(/^\d+[.)]\s*/, "")
            .replace(/[*_`]/g, "")
            .trim(),
          body: [],
        };
      } else {
        current.body.push(line);
      }
    });
    sections.push(current);
    return sections
      .map((s) => ({ title: s.title, body: s.body.join("\n").trim() }))
      .filter((s) => s.body || s.title);
  }

  function renderResult(trip, answer) {
    $("resultTitle").textContent = `${trip.origin} to ${trip.destination}`;

    const facts = $("tripFacts");
    facts.innerHTML = "";
    const bits = [
      `${prettyDate(trip.start)} – ${prettyDate(trip.end)}`,
      `${dayCount(trip.start, trip.end)} days`,
      trip.travelers === 1 ? "1 traveler" : `${trip.travelers} travelers`,
    ];
    if (trip.budget)
      bits.push(`Budget ${formatMoney(trip.currency, trip.budget)}`);
    bits.forEach((b) => facts.appendChild(el("li", "", b)));

    const container = $("sections");
    const nav = $("jumpNav");
    container.innerHTML = "";
    nav.innerHTML = "";

    const sections = splitSections(answer);
    sections.forEach((s, idx) => {
      const card = el("article", "plan-card");
      card.id = `section-${idx}`;
      if (s.title) card.appendChild(el("h2", "", s.title));
      const body = el("div", "answer");
      body.innerHTML = renderMarkdown(s.body);
      card.appendChild(body);
      container.appendChild(card);

      if (s.title) {
        const link = el("a", "", s.title);
        link.href = `#section-${idx}`;
        link.addEventListener("click", (e) => {
          e.preventDefault();
          card.scrollIntoView({ behavior: "smooth", block: "start" });
        });
        nav.appendChild(link);
      }
    });
    nav.classList.toggle("hidden", nav.children.length < 2);
  }

  /* ---------- Result actions ---------- */

  $("printBtn").addEventListener("click", () => window.print());

  const copyBtn = $("copyBtn");
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(state.answer);
      copyBtn.textContent = "Copied";
    } catch (_) {
      copyBtn.textContent = "Couldn't copy";
    }
    setTimeout(() => (copyBtn.textContent = "Copy plan"), 1800);
  });

  const shareBtn = $("shareBtn");
  if (navigator.share) {
    shareBtn.classList.remove("hidden");
    shareBtn.addEventListener("click", () => {
      const t = state.trip;
      navigator
        .share({
          title: `Trip to ${t ? t.destination : ""}`.trim(),
          text: state.answer.slice(0, 4000),
        })
        .catch(() => {});
    });
  }

  $("editBtn").addEventListener("click", () => {
    if (state.trip) fillForm(state.trip);
    formError.classList.add("hidden");
    show("plan");
  });

  newTripBtn.addEventListener("click", () => {
    if (controller) return;
    clearState();
    form.reset();
    setStyles([]);
    formError.classList.add("hidden");
    show("plan");
  });

  /* ---------- Start ---------- */

  loadState();
  if (state.trip && state.answer) {
    fillForm(state.trip);
    renderResult(state.trip, state.answer);
    show("result");
  } else {
    show("plan");
  }
})();
