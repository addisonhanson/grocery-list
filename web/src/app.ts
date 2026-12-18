import { AISLES, type Aisle, guessAisle, isAisle } from "./aisles.js";
import { parseList } from "./parse.js";

interface Item {
  id: string;
  item: string;
  checked: boolean;
  /** Section picked by hand; otherwise it's guessed from the name. */
  aisle?: string;
}

// Line icons drawn on a 24x24 grid.
const ICONS: Record<Aisle, string> = {
  Produce:
    "M12 21c1.5 0 2.7 1 4 1 3 0 6-8 6-12.2A4.9 4.9 0 0 0 17 5c-2.2 0-4 1.4-5 2-1-.6-2.8-2-5-2a4.9 4.9 0 0 0-5 4.8C2 14 5 22 8 22c1.3 0 2.5-1 4-1ZM10 2c1 .5 2 2 2 5",
  Bakery: "M5 11a3.5 3.5 0 0 1 1-6.9h12a3.5 3.5 0 0 1 1 6.9V20H5ZM9.5 9v2.5M14.5 9v2.5",
  "Meat & fish": "M2 12c3-6 11-7 15-1.5L22 7v10l-5-3.5C13 19 5 18 2 12ZM7.5 11v.01",
  "Dairy & eggs": "M9 2h6v4l2 4v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V10l2-4ZM7 14h10",
  Frozen: "M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5",
  Pantry:
    "M6 5v14c0 1.1 2.7 2 6 2s6-.9 6-2V5M6 5c0 1.1 2.7 2 6 2s6-.9 6-2-2.7-2-6-2-6 .9-6 2ZM6 12c0 1.1 2.7 2 6 2s6-.9 6-2",
  Snacks: "M21 12a9 9 0 1 1-9-9 4 4 0 0 0 4 4.5A4 4 0 0 0 21 12ZM8.5 9v.01M8 14.5v.01M13 12.5v.01M14 17v.01",
  Drinks: "M6 8h12l-1.5 13h-9ZM12 8l1.5-6H17M6.7 14h10.6",
  Household: "M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6",
  Other: "M3 10h18l-2 10H5ZM8 10l3-6M16 10l-3-6",
};

type View = "week" | "staples";

/** The server path that holds each view's list. */
const PATHS: Record<View, string> = { week: "/items", staples: "/staples" };

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const titleEl = byId("title");
const backLink = byId("back-link");
const menuBtn = byId<HTMLButtonElement>("menu-btn");
const menu = byId<HTMLDialogElement>("menu");
const staplesBtn = byId<HTMLButtonElement>("staples-btn");
const weekView = byId("week-view");
const staplesView = byId("staples-view");
const listEl = byId("list");
const staplesListEl = byId("staples-list");
const checkedListEl = byId("checked-list");
const checkedSectionEl = byId("checked-section");
const formEl = byId<HTMLFormElement>("add-form");
const inputEl = byId<HTMLInputElement>("item-input");
const statusEl = byId("status");
const toastEl = byId("toast");
const countEl = byId("count");
const printDateEl = byId("print-date");
const addStaplesBtn = byId<HTMLButtonElement>("add-staples-btn");
const printBtn = byId<HTMLButtonElement>("print-btn");
const clearBtn = byId<HTMLButtonElement>("clear-btn");
const pasteBtn = byId<HTMLButtonElement>("paste-btn");
const pasteStaplesBtn = byId<HTMLButtonElement>("paste-staples-btn");
const pasteDialog = byId<HTMLDialogElement>("paste-dialog");
const pasteForm = byId<HTMLFormElement>("paste-form");
const pasteText = byId<HTMLTextAreaElement>("paste-text");
const pasteError = byId("paste-error");
const pasteCancelBtn = byId<HTMLButtonElement>("paste-cancel-btn");
const reviewForm = byId<HTMLFormElement>("review-form");
const reviewList = byId("review-list");
const reviewBackBtn = byId<HTMLButtonElement>("review-back-btn");
const reviewAddBtn = byId<HTMLButtonElement>("review-add-btn");
const editDialog = byId<HTMLDialogElement>("edit-dialog");
const editForm = byId<HTMLFormElement>("edit-form");
const editName = byId<HTMLInputElement>("edit-name");
const editAisle = byId<HTMLSelectElement>("edit-aisle");
const removeBtn = byId<HTMLButtonElement>("remove-btn");
const cancelBtn = byId<HTMLButtonElement>("cancel-btn");

const LIST_TITLE = titleEl.textContent;
const POLL_INTERVAL_MS = 5000;
// Long enough to see the check mark land before the item moves to the cart.
const CHECK_PAUSE_MS = 350;
const TOAST_MS = 2500;
/** How far a swiped row slides; matches the width of .action in the CSS. */
const SWIPE_PX = 112;
/** Movement before a touch counts as a swipe rather than a tap. */
const SWIPE_START_PX = 10;

/** The lists as last drawn, so polling doesn't redraw when nothing changed. */
let drawn = "";
/** The URL of the item or staple open in the editor. */
let editing = "";
/** Names still to get, so pasted lists can skip them. */
let onList = new Set<string>();
/** Names saved as staples. */
let stapleNames = new Set<string>();
/** The row swiped open, if any. */
let openRow: HTMLElement | null = null;
/** True during a swipe, when redrawing would pull the row away. */
let swiping = false;
/** Which list the paste dialog adds to. */
let pasteView: View = "week";
let toastTimer = 0;

function currentView(): View {
  return location.hash === "#staples" ? "staples" : "week";
}

async function send(
  method: string,
  path: string,
  body?: Partial<Item>,
): Promise<void> {
  const res = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  // 404 means someone else removed the item; the refresh after every change
  // will drop it here too.
  if (!res.ok && res.status !== 404) {
    throw new Error(`${method} ${path} failed: ${res.status}`);
  }
}

async function fetchList(view: View): Promise<Item[]> {
  const res = await fetch(PATHS[view]);
  if (!res.ok) {
    throw new Error(`GET ${PATHS[view]} failed: ${res.status}`);
  }
  return res.json();
}

/** Makes a change, then redraws from the server whether or not it worked. */
async function change(action: Promise<unknown>): Promise<void> {
  try {
    await action;
  } catch (err) {
    drawn = "";
    await refresh();
    showError(err);
    return;
  }
  await refresh();
}

async function toggleItem(item: Item, button: HTMLElement): Promise<void> {
  const checked = !item.checked;
  button.classList.toggle("checked", checked);
  await Promise.all([
    send("PUT", `/items/${item.id}`, { checked }),
    new Promise((done) => setTimeout(done, checked ? CHECK_PAUSE_MS : 0)),
  ]);
}

function aisleOf(item: Item): Aisle {
  return isAisle(item.aisle) ? item.aisle : guessAisle(item.item);
}

function openEditor(view: View, item: Item): void {
  editing = `${PATHS[view]}/${item.id}`;
  editName.value = item.item;
  editAisle.replaceChildren(
    new Option(`Automatic (${guessAisle(item.item)})`, ""),
    ...AISLES.map((aisle) => new Option(aisle, aisle)),
  );
  editAisle.value = isAisle(item.aisle) ? item.aisle : "";
  editDialog.showModal();
}

function makeCheckbox(item: Item): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = item.checked ? "check checked" : "check";
  button.innerHTML =
    '<span class="box"><svg viewBox="0 0 16 16" aria-hidden="true">' +
    '<path d="M3 8.5 6.5 12 13 4.5"/></svg></span>';
  button.setAttribute(
    "aria-label",
    item.checked
      ? `Put ${item.item} back on the list`
      : `Check off ${item.item}`,
  );
  button.addEventListener("click", () => {
    void change(toggleItem(item, button));
  });
  return button;
}

function showToast(message: string): void {
  toastEl.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.textContent = ""), TOAST_MS);
}

async function addToStaples(item: Item): Promise<void> {
  await send("POST", "/staples", { item: item.item, aisle: item.aisle });
  showToast(`Added ${item.item} to staples`);
}

/**
 * Shows a row swiped right (positive) or left, or 0 for closed. The CSS moves
 * the row aside for a right swipe, and brings Delete in over it for a left one.
 */
function slideRow(li: HTMLElement, offset: number): void {
  li.style.setProperty("--swipe", `${offset}px`);
  li.dataset.swipe = offset > 0 ? "right" : offset < 0 ? "left" : "";
}

function closeOpenRow(): void {
  if (openRow) {
    slideRow(openRow, 0);
    openRow = null;
  }
}

/** Lets a row be swiped to uncover the action buttons behind it. */
function makeSwipeable(
  li: HTMLElement,
  slide: HTMLElement,
  canSwipeRight: boolean,
): void {
  let start: { x: number; y: number; offset: number } | null = null;
  let offset = 0;
  let moved = false;

  slide.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) {
      return;
    }
    offset = openRow === li ? (li.dataset.swipe === "right" ? 1 : -1) * SWIPE_PX : 0;
    start = { x: e.clientX, y: e.clientY, offset };
    moved = false;
  });

  slide.addEventListener("pointermove", (e) => {
    if (!start) {
      return;
    }
    const dx = e.clientX - start.x;
    if (!moved) {
      if (Math.abs(e.clientY - start.y) > SWIPE_START_PX) {
        start = null; // scrolling
        return;
      }
      if (Math.abs(dx) < SWIPE_START_PX) {
        return;
      }
      moved = true;
      swiping = true;
      slide.setPointerCapture(e.pointerId);
      li.classList.add("dragging");
    }
    offset = Math.max(
      -SWIPE_PX,
      Math.min(canSwipeRight ? SWIPE_PX : 0, start.offset + dx),
    );
    slideRow(li, offset);
  });

  const finish = (): void => {
    if (start && moved) {
      swiping = false;
      li.classList.remove("dragging");
      const open = Math.abs(offset) > SWIPE_PX / 2;
      slideRow(li, open ? Math.sign(offset) * SWIPE_PX : 0);
      openRow = open ? li : null;
    }
    start = null;
  };
  slide.addEventListener("pointerup", finish);
  slide.addEventListener("pointercancel", finish);

  // The end of a swipe isn't a tap, and a tap on an open row just closes it.
  slide.addEventListener(
    "click",
    (e) => {
      if (moved) {
        moved = false;
        e.stopPropagation();
      } else if (openRow === li) {
        e.stopPropagation();
        closeOpenRow();
      }
    },
    true,
  );
}

function makeAction(
  className: string,
  label: string,
  action: () => Promise<void>,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `action ${className}`;
  button.textContent = label;
  button.addEventListener("click", () => {
    closeOpenRow();
    void change(action());
  });
  return button;
}

function makeRow(view: View, item: Item): HTMLLIElement {
  const li = document.createElement("li");
  const slide = document.createElement("div");
  slide.className = "slide";
  const text = document.createElement("button");
  text.type = "button";
  text.className = "item-text";
  text.textContent = item.item;
  text.addEventListener("click", () => openEditor(view, item));
  if (view === "week") {
    slide.append(makeCheckbox(item));
    const isStaple = stapleNames.has(nameKey(item.item));
    const staple = makeAction(
      "to-staples",
      isStaple ? "Already a staple" : "Add to staples",
      () => addToStaples(item),
    );
    staple.disabled = isStaple;
    li.append(staple);
  }
  slide.append(text);
  li.append(
    makeAction("delete", "Delete", () =>
      send("DELETE", `${PATHS[view]}/${item.id}`),
    ),
    slide,
  );
  makeSwipeable(li, slide, view === "week");
  return li;
}

/** Groups items into one section per aisle, in store order. */
function makeSections(view: View, items: Item[]): HTMLElement[] {
  return AISLES.flatMap((aisle) => {
    const inAisle = items.filter((item) => aisleOf(item) === aisle);
    if (inAisle.length === 0) {
      return [];
    }
    const section = document.createElement("section");
    section.className = "aisle";
    section.dataset.aisle = aisle;
    const heading = document.createElement("h2");
    heading.innerHTML =
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[aisle]}"/></svg>`;
    heading.append(aisle);
    const ul = document.createElement("ul");
    ul.append(...inAisle.map((item) => makeRow(view, item)));
    section.append(heading, ul);
    return [section];
  });
}

function makeEmpty(message: string): HTMLElement {
  const empty = document.createElement("p");
  empty.className = "empty";
  empty.textContent = message;
  return empty;
}

function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

function render(items: Item[], staples: Item[]): void {
  const snapshot = JSON.stringify([items, staples]);
  if (snapshot === drawn || swiping) {
    return;
  }
  drawn = snapshot;
  openRow = null;

  const active = items.filter((it) => !it.checked);
  const checked = items.filter((it) => it.checked);

  if (items.length === 0) {
    countEl.textContent = "Nothing on the list";
  } else if (active.length === 0) {
    countEl.textContent = "Everything's in the cart";
  } else {
    countEl.textContent = `${active.length} to get`;
  }
  clearBtn.hidden = items.length === 0;
  printBtn.hidden = active.length === 0;

  onList = new Set(active.map((it) => nameKey(it.item)));
  stapleNames = new Set(staples.map((it) => nameKey(it.item)));
  const missing = [...stapleNames].filter((key) => !onList.has(key));
  addStaplesBtn.textContent = `+ Add staples (${missing.length})`;
  addStaplesBtn.hidden = missing.length === 0;

  listEl.replaceChildren(...makeSections("week", active));
  if (items.length === 0) {
    listEl.append(
      makeEmpty(
        staples.length === 0
          ? "Add what you need below. Save the things you always buy under Staples in the menu."
          : "Start with your staples, then add anything else below.",
      ),
    );
  }
  checkedListEl.replaceChildren(...checked.map((it) => makeRow("week", it)));
  checkedSectionEl.hidden = checked.length === 0;

  staplesListEl.replaceChildren(...makeSections("staples", staples));
  if (staples.length === 0) {
    staplesListEl.append(makeEmpty("No staples yet. Add your first one below."));
  }
}

function showView(): void {
  const view = currentView();
  weekView.hidden = view !== "week";
  staplesView.hidden = view !== "staples";
  backLink.hidden = view === "week";
  menuBtn.hidden = view !== "week";
  pasteStaplesBtn.hidden = view !== "staples";
  titleEl.textContent = view === "week" ? LIST_TITLE : "Staples";
  inputEl.placeholder = view === "week" ? "Add an item…" : "Add a staple…";
  inputEl.setAttribute(
    "aria-label",
    view === "week" ? "Add an item" : "Add a staple",
  );
  window.scrollTo(0, 0);
}

function showError(err: unknown): void {
  statusEl.textContent =
    err instanceof Error ? err.message : "Something went wrong";
  statusEl.classList.add("error");
}

function clearError(): void {
  statusEl.textContent = "";
  statusEl.classList.remove("error");
}

async function refresh(): Promise<void> {
  try {
    render(...(await Promise.all([fetchList("week"), fetchList("staples")])));
    clearError();
  } catch (err) {
    showError(err);
  }
}

formEl.addEventListener("submit", (e) => {
  e.preventDefault();
  const item = inputEl.value.trim();
  if (item === "") {
    return;
  }
  inputEl.value = "";
  inputEl.focus();
  void change(send("POST", PATHS[currentView()], { item }));
});

addStaplesBtn.addEventListener("click", () => {
  void change(send("POST", "/items/staples"));
});

clearBtn.addEventListener("click", () => {
  menu.close();
  if (confirm("Clear this week's list? Your staples stay saved.")) {
    void change(send("DELETE", "/items"));
  }
});

function showPasteStep(step: "paste" | "review"): void {
  pasteForm.hidden = step !== "paste";
  reviewForm.hidden = step !== "review";
}

function checkedNames(): string[] {
  return [...reviewList.querySelectorAll<HTMLInputElement>("input:checked")].map(
    (box) => box.value,
  );
}

function updateReviewCount(): void {
  const count = checkedNames().length;
  reviewAddBtn.textContent = count === 1 ? "Add 1 item" : `Add ${count} items`;
  reviewAddBtn.disabled = count === 0;
}

function openPaste(): void {
  pasteView = currentView();
  pasteText.value = "";
  pasteError.textContent = "";
  showPasteStep("paste");
  pasteDialog.showModal();
}

pasteBtn.addEventListener("click", () => {
  menu.close();
  openPaste();
});
pasteStaplesBtn.addEventListener("click", openPaste);

pasteForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const found = parseList(pasteText.value);
  if (found.length === 0) {
    pasteError.textContent = "No items found. Put each item on its own line.";
    return;
  }
  pasteError.textContent = "";
  const existing = pasteView === "week" ? onList : stapleNames;
  const existingNote =
    pasteView === "week" ? "Already on your list" : "Already a staple";
  reviewList.replaceChildren(
    ...found.map(({ name, source, likely }) => {
      const already = existing.has(nameKey(name));
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = name;
      box.checked = likely && !already;

      const text = document.createElement("span");
      text.textContent = name;
      const note = already ? existingNote : source;
      if (nameKey(note) !== nameKey(name)) {
        const small = document.createElement("small");
        small.textContent = note;
        text.append(small);
      }
      const label = document.createElement("label");
      label.append(box, text);
      return label;
    }),
  );
  updateReviewCount();
  showPasteStep("review");
  reviewList.scrollTop = 0;
});

reviewList.addEventListener("change", updateReviewCount);
reviewBackBtn.addEventListener("click", () => showPasteStep("paste"));
pasteCancelBtn.addEventListener("click", () => pasteDialog.close());

async function addAll(view: View, names: string[]): Promise<void> {
  // One at a time, to keep them in order.
  for (const item of names) {
    await send("POST", PATHS[view], { item });
  }
}

reviewForm.addEventListener("submit", (e) => {
  e.preventDefault();
  pasteDialog.close();
  void change(addAll(pasteView, checkedNames()));
});

editForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const item = editName.value.trim();
  if (item === "") {
    return;
  }
  editDialog.close();
  void change(send("PUT", editing, { item, aisle: editAisle.value }));
});

removeBtn.addEventListener("click", () => {
  editDialog.close();
  void change(send("DELETE", editing));
});

cancelBtn.addEventListener("click", () => editDialog.close());

menuBtn.addEventListener("click", () => menu.showModal());

// A click on the dialog itself, not its buttons, is on the backdrop.
menu.addEventListener("click", (e) => {
  if (e.target === menu) {
    menu.close();
  }
});

staplesBtn.addEventListener("click", () => {
  menu.close();
  location.hash = "staples";
});

printBtn.addEventListener("click", () => window.print());

window.addEventListener("beforeprint", () => {
  printDateEl.textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
});

// Touching anything else closes a swiped-open row.
document.addEventListener("pointerdown", (e) => {
  if (openRow && !openRow.contains(e.target as Node)) {
    closeOpenRow();
  }
});

window.addEventListener("hashchange", showView);

showView();
void refresh();
setInterval(() => void refresh(), POLL_INTERVAL_MS);
