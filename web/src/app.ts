interface Item {
  item: string;
  checked: boolean;
}

const listEl = document.getElementById("list") as HTMLUListElement;
const checkedListEl = document.getElementById("checked-list") as HTMLUListElement;
const checkedSectionEl = document.getElementById("checked-section") as HTMLElement;
const formEl = document.getElementById("add-form") as HTMLFormElement;
const inputEl = document.getElementById("item-input") as HTMLInputElement;
const statusEl = document.getElementById("status") as HTMLParagraphElement;
const countEl = document.getElementById("count") as HTMLParagraphElement;
const clearBtn = document.getElementById("clear-btn") as HTMLButtonElement;

const POLL_INTERVAL_MS = 5000;

async function fetchItems(): Promise<Item[]> {
  const res = await fetch("/items");
  if (!res.ok) {
    throw new Error(`GET /items failed: ${res.status}`);
  }
  // The server encodes an empty list as JSON null.
  const items: Item[] | null = await res.json();
  return items ?? [];
}

async function addItem(item: string): Promise<void> {
  const res = await fetch("/items", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ item }),
  });
  if (!res.ok) {
    throw new Error(`POST /items failed: ${res.status}`);
  }
}

async function updateItem(
  index: number,
  fields: { item?: string; checked?: boolean },
): Promise<void> {
  const res = await fetch(`/items/${index}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });
  if (!res.ok) {
    throw new Error(`PUT /items/${index} failed: ${res.status}`);
  }
}

async function clearAll(): Promise<void> {
  const res = await fetch("/items", { method: "DELETE" });
  if (!res.ok) {
    throw new Error(`DELETE /items failed: ${res.status}`);
  }
}

function makeRow(item: Item, index: number): HTMLLIElement {
  const li = document.createElement("li");

  const text = document.createElement("span");
  text.className = "item-text";
  text.textContent = item.item;
  text.addEventListener("click", () => {
    const updated = prompt("Edit item:", item.item);
    if (updated !== null && updated.trim() !== "" && updated !== item.item) {
      void updateItem(index, { item: updated.trim() })
        .then(refresh)
        .catch(showError);
    }
  });

  const toggle = document.createElement("button");
  toggle.className = item.checked ? "circle checked" : "circle";
  toggle.innerHTML =
    '<span class="ring"><svg viewBox="0 0 16 16" aria-hidden="true">' +
    '<path d="M3 8.5 6.5 12 13 4.5"/></svg></span>';
  toggle.setAttribute(
    "aria-label",
    item.checked
      ? `Put ${item.item} back on the list`
      : `Check off ${item.item}`,
  );
  toggle.addEventListener("click", () => {
    void updateItem(index, { checked: !item.checked })
      .then(refresh)
      .catch(showError);
  });

  li.appendChild(toggle);
  li.appendChild(text);
  return li;
}

function render(items: Item[]): void {
  listEl.replaceChildren();
  checkedListEl.replaceChildren();

  const active = items.filter((it) => !it.checked);
  const checked = items.filter((it) => it.checked);

  if (items.length === 0) {
    countEl.textContent = "";
  } else if (active.length === 0) {
    countEl.textContent = "All in the cart";
  } else {
    countEl.textContent =
      active.length === 1 ? "1 to get" : `${active.length} to get`;
  }
  clearBtn.hidden = items.length === 0;

  if (active.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent =
      items.length === 0
        ? "Nothing to buy yet — add your first item below"
        : "All set — everything's in the cart";
    listEl.appendChild(empty);
  }

  // Indices refer to positions in the full server-side list, so build rows
  // from the original array to keep them valid.
  items.forEach((item, index) => {
    const row = makeRow(item, index);
    (item.checked ? checkedListEl : listEl).appendChild(row);
  });

  checkedSectionEl.hidden = checked.length === 0;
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
    render(await fetchItems());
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
  void addItem(item).then(refresh).catch(showError);
});

clearBtn.addEventListener("click", () => {
  if (confirm("Clear the whole list and start fresh?")) {
    void clearAll().then(refresh).catch(showError);
  }
});

void refresh();
setInterval(() => void refresh(), POLL_INTERVAL_MS);
