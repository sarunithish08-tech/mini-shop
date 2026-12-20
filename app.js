/* =========================================================
   Paperwing Mini Shop - app.js

   Order of this file:
   1. Settings and product data
   2. State (the cart)
   3. Helper functions (money, storage)
   4. Cart functions (add / change / remove / totals)
   5. Render functions (build the page from the data)
   6. Checkout preview (modal dialog)
   7. Event listeners (event delegation)
   8. Start the app

   Rule used everywhere: the page is always DRAWN FROM the data
   (products + cart). We never edit prices on the page by hand.
   ========================================================= */

/* ---------- 1. SETTINGS AND PRODUCT DATA ---------- */

const MAX_QTY = 10;              // most of one item a person can buy
const DELIVERY_FEE = 49;         // delivery charge in rupees
const FREE_DELIVERY_FROM = 999;  // subtotal at which delivery becomes free
const DISCOUNT_FROM = 2000;      // subtotal at which the discount starts
const DISCOUNT_RATE = 0.1;       // 10% discount
const STORAGE_KEY = "paperwing.cart";

// All products are made up. Prices are NUMBERS (we format them only when showing them).
// imageText is shown on a coloured tile instead of a photo.
const products = [
  { id: 1,  name: "Spiral Notebook A5",   price: 120,  category: "Stationery", imageText: "NB", tint: "#ffe9a8" },
  { id: 2,  name: "Gel Pen Pack (10)",    price: 80,   category: "Stationery", imageText: "PEN", tint: "#cfe3ff" },
  { id: 3,  name: "Sticky Notes Set",     price: 60,   category: "Stationery", imageText: "SN", tint: "#ffd5dc" },
  { id: 4,  name: "LED Desk Lamp",        price: 650,  category: "Desk",       imageText: "LAMP", tint: "#d6f2dd" },
  { id: 5,  name: "Laptop Stand",         price: 1299, category: "Desk",       imageText: "STAND", tint: "#e2dcff" },
  { id: 6,  name: "Steel Water Bottle",   price: 349,  category: "Desk",       imageText: "BTL", tint: "#c9f0f0" },
  { id: 7,  name: "Wireless Mouse",       price: 799,  category: "Tech",       imageText: "MS", tint: "#cfe3ff" },
  { id: 8,  name: "USB-C Hub",            price: 1499, category: "Tech",       imageText: "HUB", tint: "#ffe3c7" },
  { id: 9,  name: "Over-ear Headphones",  price: 2299, category: "Tech",       imageText: "HP", tint: "#e2dcff" },
  { id: 10, name: "Day Backpack",         price: 1899, category: "Bags",       imageText: "BAG", tint: "#d6f2dd" },
];

/* ---------- 2. STATE ---------- */

// The cart is an object: { productId: quantity }
// Example: { 1: 2, 4: 1 } means 2 notebooks and 1 desk lamp.
let cart = {};

// The selected category filter ("All" shows every product)
let activeCategory = "All";

let toastTimer; // used to hide the small message after a moment

/* ---------- 3. PAGE ELEMENTS ---------- */

const filtersBox = document.getElementById("filters");
const productGrid = document.getElementById("product-grid");
const cartLink = document.getElementById("cart-link");
const cartCount = document.getElementById("cart-count");
const cartEmpty = document.getElementById("cart-empty");
const cartContent = document.getElementById("cart-content");
const cartBody = document.getElementById("cart-body");
const cartNudge = document.getElementById("cart-nudge");
const sumSubtotal = document.getElementById("sum-subtotal");
const sumDiscount = document.getElementById("sum-discount");
const discountRow = document.getElementById("discount-row");
const sumDelivery = document.getElementById("sum-delivery");
const sumTotal = document.getElementById("sum-total");
const checkoutBtn = document.getElementById("checkout-btn");
const dialog = document.getElementById("checkout-dialog");
const dialogBody = document.getElementById("dialog-body");
const toast = document.getElementById("toast");

/* ---------- 4. HELPER FUNCTIONS ---------- */

// 1299 -> "₹1,299"
function formatMoney(amount) {
  return amount.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

// Finds a product by its ID (never by its position in the array)
function getProduct(id) {
  return products.find(function (product) {
    return product.id === id;
  });
}

// Creates an element with a class and text (textContent is safe)
function createEl(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    toast.classList.remove("show");
  }, 1800);
}

// Saves the cart in LocalStorage
function saveCart() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
  } catch (error) {
    console.warn("Could not save the cart:", error);
  }
}

// Loads the cart. try/catch plus checks protect the app from broken data.
function loadCart() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) {
      return {};
    }

    const parsed = JSON.parse(saved);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Saved cart is not an object");
    }

    // Keep only real products with a sensible quantity
    const clean = {};
    Object.keys(parsed).forEach(function (key) {
      const id = Number(key);
      const qty = parsed[key];
      if (getProduct(id) && Number.isInteger(qty) && qty > 0) {
        clean[id] = Math.min(qty, MAX_QTY);
      }
    });
    return clean;
  } catch (error) {
    console.warn("Saved cart was invalid and has been reset:", error);
    return {};
  }
}

/* ---------- 5. CART FUNCTIONS ---------- */

// Every cart change ends here: save it, then redraw the cart
function commitCart() {
  saveCart();
  renderCart();
}

function addToCart(id) {
  const product = getProduct(id);
  const current = cart[id] || 0;

  if (current >= MAX_QTY) {
    showToast("You can buy up to " + MAX_QTY + " of each item.");
    return;
  }

  cart[id] = current + 1;
  showToast("Added " + product.name);
  commitCart();
}

// delta is +1 (more) or -1 (fewer)
function changeQuantity(id, delta) {
  const newQty = (cart[id] || 0) + delta;

  if (newQty <= 0) {
    delete cart[id];            // quantity reached zero: remove the item
  } else if (newQty > MAX_QTY) {
    showToast("You can buy up to " + MAX_QTY + " of each item.");
    return;
  } else {
    cart[id] = newQty;
  }
  commitCart();
}

function removeItem(id) {
  delete cart[id];
  commitCart();
}

// Turns the cart object into a list of lines we can show:
// [{ product, qty, lineTotal }, ...]
function getCartLines() {
  return Object.keys(cart).map(function (key) {
    const product = getProduct(Number(key));
    const qty = cart[key];
    return { product: product, qty: qty, lineTotal: product.price * qty };
  });
}

// Calculates every number shown in the totals box
function calculateTotals(lines) {
  // reduce() adds up all the line totals into one number
  const subtotal = lines.reduce(function (sum, line) {
    return sum + line.lineTotal;
  }, 0);

  // Rule 1: 10% discount when the subtotal is 2000 or more
  const discount = subtotal >= DISCOUNT_FROM ? Math.round(subtotal * DISCOUNT_RATE) : 0;

  // Rule 2: delivery is 49, but free from 999 (and nothing when the cart is empty)
  let delivery = 0;
  if (subtotal > 0 && subtotal < FREE_DELIVERY_FROM) {
    delivery = DELIVERY_FEE;
  }

  const total = subtotal - discount + delivery;
  return { subtotal: subtotal, discount: discount, delivery: delivery, total: total };
}

// A helpful message that shows how close the customer is to the next reward
function getNudge(subtotal) {
  if (subtotal < FREE_DELIVERY_FROM) {
    return "Add " + formatMoney(FREE_DELIVERY_FROM - subtotal) + " more for free delivery.";
  }
  if (subtotal < DISCOUNT_FROM) {
    return "Add " + formatMoney(DISCOUNT_FROM - subtotal) + " more to get 10% off.";
  }
  return "You have free delivery and 10% off.";
}

/* ---------- 6. RENDER FUNCTIONS ---------- */

// Category buttons are created from the data, so a new category appears automatically
function renderFilters() {
  const categories = ["All"];
  products.forEach(function (product) {
    if (!categories.includes(product.category)) {
      categories.push(product.category);
    }
  });

  filtersBox.textContent = "";
  categories.forEach(function (category) {
    const button = createEl("button", "filter-btn", category);
    button.type = "button";
    button.dataset.category = category;
    const isActive = category === activeCategory;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
    filtersBox.appendChild(button);
  });
}

// Builds one product card for each product in the array
function renderProducts() {
  productGrid.textContent = "";

  const visible = products.filter(function (product) {
    return activeCategory === "All" || product.category === activeCategory;
  });

  visible.forEach(function (product) {
    const card = createEl("article", "product-card");

    const tile = createEl("div", "tile");
    tile.style.backgroundColor = product.tint;
    tile.setAttribute("aria-hidden", "true");
    tile.textContent = product.imageText;

    const button = createEl("button", "add-btn", "Add to cart");
    button.type = "button";
    button.dataset.id = product.id; // the product id is stored in a data attribute
    button.setAttribute("aria-label", "Add " + product.name + " to cart");

    card.appendChild(tile);
    card.appendChild(createEl("p", "product-category", product.category));
    card.appendChild(createEl("h3", "product-name", product.name));
    card.appendChild(createEl("p", "product-price", formatMoney(product.price)));
    card.appendChild(button);
    productGrid.appendChild(card);
  });
}

// Creates a small button for the cart table
function createCartButton(className, text, label, id, action) {
  const button = createEl("button", className, text);
  button.type = "button";
  button.dataset.id = id;
  if (action) {
    button.dataset.action = action;
  }
  button.setAttribute("aria-label", label);
  return button;
}

function renderCart() {
  const lines = getCartLines();
  const itemCount = lines.reduce(function (sum, line) {
    return sum + line.qty;
  }, 0);

  // Update the number in the header
  cartCount.textContent = itemCount;
  cartLink.setAttribute("aria-label", "Cart, " + itemCount + (itemCount === 1 ? " item" : " items"));

  // Empty cart: show the friendly message and hide the table
  if (lines.length === 0) {
    cartEmpty.hidden = false;
    cartContent.hidden = true;
    cartBody.textContent = "";
    return;
  }

  cartEmpty.hidden = true;
  cartContent.hidden = false;
  cartBody.textContent = "";

  // One table row per item in the cart
  lines.forEach(function (line) {
    const product = line.product;
    const row = document.createElement("tr");

    // Cell 1: name, price each, remove button
    const itemCell = document.createElement("td");
    itemCell.appendChild(createEl("div", "item-name", product.name));
    itemCell.appendChild(createEl("div", "item-price", formatMoney(product.price) + " each"));
    itemCell.appendChild(createCartButton("remove-btn", "Remove", "Remove " + product.name + " from cart", product.id, "remove"));

    // Cell 2: quantity buttons
    const qtyCell = document.createElement("td");
    const qtyBox = createEl("div", "qty");
    const minus = createCartButton("qty-btn", "\u2212", "Decrease quantity of " + product.name, product.id, "decrease");
    const plus = createCartButton("qty-btn", "+", "Increase quantity of " + product.name, product.id, "increase");
    plus.disabled = line.qty >= MAX_QTY;
    qtyBox.appendChild(minus);
    qtyBox.appendChild(createEl("span", "qty-value", line.qty));
    qtyBox.appendChild(plus);
    qtyCell.appendChild(qtyBox);

    // Cell 3: line total (price x quantity)
    const totalCell = createEl("td", "num");
    totalCell.appendChild(createEl("span", "line-total", formatMoney(line.lineTotal)));

    row.appendChild(itemCell);
    row.appendChild(qtyCell);
    row.appendChild(totalCell);
    cartBody.appendChild(row);
  });

  // Totals box
  const totals = calculateTotals(lines);
  sumSubtotal.textContent = formatMoney(totals.subtotal);
  discountRow.hidden = totals.discount === 0;
  sumDiscount.textContent = "\u2212" + formatMoney(totals.discount);
  sumDelivery.textContent = totals.delivery === 0 ? "Free" : formatMoney(totals.delivery);
  sumTotal.textContent = formatMoney(totals.total);
  cartNudge.textContent = getNudge(totals.subtotal);
}

/* ---------- 7. CHECKOUT PREVIEW (MODAL) ---------- */

// Builds the order summary inside the dialog
function renderCheckout() {
  const lines = getCartLines();
  const totals = calculateTotals(lines);

  dialogBody.textContent = "";
  dialogBody.appendChild(createEl("h2", "", "Order preview")).id = "dialog-title";
  dialogBody.appendChild(
    createEl("p", "demo-banner", "Demonstration only. No payment is taken and no order is placed.")
  );

  const list = createEl("ul", "order-list");
  lines.forEach(function (line) {
    const item = document.createElement("li");
    const name = createEl("span", "", line.product.name + " ");
    name.appendChild(createEl("span", "order-qty", "x " + line.qty));
    item.appendChild(name);
    item.appendChild(createEl("span", "", formatMoney(line.lineTotal)));
    list.appendChild(item);
  });
  dialogBody.appendChild(list);

  // Totals (same numbers as the cart)
  const summary = createEl("dl", "summary");
  addSummaryRow(summary, "Subtotal", formatMoney(totals.subtotal), "");
  if (totals.discount > 0) {
    addSummaryRow(summary, "Discount (10%)", "\u2212" + formatMoney(totals.discount), "discount-row");
  }
  addSummaryRow(summary, "Delivery", totals.delivery === 0 ? "Free" : formatMoney(totals.delivery), "");
  addSummaryRow(summary, "Total", formatMoney(totals.total), "total-row");
  dialogBody.appendChild(summary);

  // Buttons
  const actions = createEl("div", "dialog-actions");
  const back = createEl("button", "btn btn-outline", "Back to cart");
  back.type = "button";
  back.dataset.dialogAction = "close";
  const confirm = createEl("button", "btn btn-primary", "Confirm demo order");
  confirm.type = "button";
  confirm.dataset.dialogAction = "confirm";
  actions.appendChild(back);
  actions.appendChild(confirm);
  dialogBody.appendChild(actions);
}

function addSummaryRow(parent, label, value, extraClass) {
  const row = createEl("div", "summary-row " + extraClass);
  row.appendChild(createEl("dt", "", label));
  row.appendChild(createEl("dd", "", value));
  parent.appendChild(row);
}

function openCheckout() {
  if (getCartLines().length === 0) {
    return;
  }
  renderCheckout();
  dialog.showModal(); // opens the dialog as a modal
}

// Shown after "Confirm demo order": the cart is cleared, nothing is sent anywhere
function showDemoConfirmation() {
  cart = {};
  commitCart();

  dialogBody.textContent = "";
  const done = createEl("div", "dialog-done");
  done.appendChild(createEl("h2", "", "Demo order confirmed")).id = "dialog-title";
  done.appendChild(
    createEl("p", "", "This was only a demonstration. No payment was taken and nothing will be delivered.")
  );
  const close = createEl("button", "btn btn-primary", "Back to shop");
  close.type = "button";
  close.dataset.dialogAction = "close";
  done.appendChild(close);
  dialogBody.appendChild(done);
}

/* ---------- 8. EVENT LISTENERS (EVENT DELEGATION) ---------- */

// One listener for all "Add to cart" buttons
productGrid.addEventListener("click", function (event) {
  const button = event.target.closest(".add-btn");
  if (button) {
    addToCart(Number(button.dataset.id));
  }
});

// One listener for all category buttons
filtersBox.addEventListener("click", function (event) {
  const button = event.target.closest(".filter-btn");
  if (button) {
    activeCategory = button.dataset.category;
    renderFilters();
    renderProducts();
  }
});

// One listener for every button inside the cart table
cartBody.addEventListener("click", function (event) {
  const button = event.target.closest("button");
  if (!button) {
    return;
  }

  const id = Number(button.dataset.id);
  const action = button.dataset.action;

  if (action === "increase") {
    changeQuantity(id, 1);
  } else if (action === "decrease") {
    changeQuantity(id, -1);
  } else if (action === "remove") {
    removeItem(id);
  }
});

checkoutBtn.addEventListener("click", openCheckout);

// Buttons inside the dialog
dialog.addEventListener("click", function (event) {
  const button = event.target.closest("button");

  if (button && button.dataset.dialogAction === "close") {
    dialog.close();
  } else if (button && button.dataset.dialogAction === "confirm") {
    showDemoConfirmation();
  } else if (event.target === dialog) {
    dialog.close(); // a click on the dark background closes the dialog
  }
});

/* ---------- 9. START THE APP ---------- */

function init() {
  cart = loadCart();   // bring back the saved cart
  renderFilters();
  renderProducts();
  renderCart();
}

init();
