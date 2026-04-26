const express = require("express");
const cors = require("cors");
const { v4: uuidv4 } = require("uuid");

const app = express();
const PORT = 5000;

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ─── In-Memory Data Store ──────────────────────────────────────────────────────
let products = [
  {
    id: uuidv4(),
    name: "Wireless Noise-Cancelling Headphones",
    category: "Electronics",
    price: 299.99,
    stock: 45,
    description: "Premium over-ear headphones with 30-hour battery life.",
    createdAt: new Date("2024-01-15").toISOString(),
  },
  {
    id: uuidv4(),
    name: "Ergonomic Office Chair",
    category: "Furniture",
    price: 549.0,
    stock: 12,
    description: "Lumbar-support mesh chair with adjustable armrests.",
    createdAt: new Date("2024-02-03").toISOString(),
  },
  {
    id: uuidv4(),
    name: "Mechanical Keyboard",
    category: "Electronics",
    price: 129.95,
    stock: 78,
    description: "Tactile brown-switch keyboard with RGB backlight.",
    createdAt: new Date("2024-02-20").toISOString(),
  },
  {
    id: uuidv4(),
    name: "Stainless Steel Water Bottle",
    category: "Kitchen",
    price: 34.99,
    stock: 200,
    description: "Insulated 32oz bottle keeps drinks cold for 24 hours.",
    createdAt: new Date("2024-03-01").toISOString(),
  },
  {
    id: uuidv4(),
    name: "Running Shoes",
    category: "Sports",
    price: 119.0,
    stock: 60,
    description: "Lightweight trail runners with breathable mesh upper.",
    createdAt: new Date("2024-03-10").toISOString(),
  },
  {
    id: uuidv4(),
    name: "Smart Watch",
    category: "Electronics",
    price: 399.0,
    stock: 30,
    description: "Health-tracking smartwatch with GPS and heart rate monitor.",
    createdAt: new Date("2024-03-15").toISOString(),
  },
];

// ─── Validation Helper ─────────────────────────────────────────────────────────
function validateProduct(data) {
  const errors = [];
  if (!data.name || String(data.name).trim().length < 2)
    errors.push("Name must be at least 2 characters.");
  if (!data.category || String(data.category).trim().length < 2)
    errors.push("Category is required.");
  if (data.price === undefined || isNaN(Number(data.price)) || Number(data.price) < 0)
    errors.push("Price must be a non-negative number.");
  if (data.stock === undefined || isNaN(Number(data.stock)) || Number(data.stock) < 0)
    errors.push("Stock must be a non-negative integer.");
  return errors;
}

// ─── Routes ───────────────────────────────────────────────────────────────────

/**
 * GET /products
 * Query params:
 *   search   – filter by name/category (case-insensitive)
 *   category – filter by exact category
 *   page     – page number (default 1)
 *   limit    – items per page (default 10)
 *   sortBy   – field to sort (name | price | stock | createdAt)
 *   order    – asc | desc (default asc)
 */
app.get("/products", (req, res) => {
  try {
    let { search, category, page = 1, limit = 10, sortBy = "createdAt", order = "desc" } = req.query;

    page = parseInt(page);
    limit = parseInt(limit);

    let filtered = [...products];

    // Search
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.description && p.description.toLowerCase().includes(q))
      );
    }

    // Category filter
    if (category && category !== "all") {
      filtered = filtered.filter(
        (p) => p.category.toLowerCase() === category.toLowerCase()
      );
    }

    // Sort
    const validSort = ["name", "price", "stock", "createdAt"];
    if (validSort.includes(sortBy)) {
      filtered.sort((a, b) => {
        let valA = a[sortBy];
        let valB = b[sortBy];
        if (typeof valA === "string") valA = valA.toLowerCase();
        if (typeof valB === "string") valB = valB.toLowerCase();
        if (valA < valB) return order === "asc" ? -1 : 1;
        if (valA > valB) return order === "asc" ? 1 : -1;
        return 0;
      });
    }

    // Pagination
    const total = filtered.length;
    const totalPages = Math.ceil(total / limit);
    const paginated = filtered.slice((page - 1) * limit, page * limit);

    // Unique categories for dropdown
    const categories = [...new Set(products.map((p) => p.category))].sort();

    res.json({
      data: paginated,
      meta: { total, page, limit, totalPages, categories },
    });
  } catch (err) {
    res.status(500).json({ error: "Server error", message: err.message });
  }
});

/**
 * GET /products/:id
 */
app.get("/products/:id", (req, res) => {
  const product = products.find((p) => p.id === req.params.id);
  if (!product) return res.status(404).json({ error: "Product not found." });
  res.json(product);
});

/**
 * POST /products
 */
app.post("/products", (req, res) => {
  const errors = validateProduct(req.body);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });

  const newProduct = {
    id: uuidv4(),
    name: String(req.body.name).trim(),
    category: String(req.body.category).trim(),
    price: parseFloat(Number(req.body.price).toFixed(2)),
    stock: parseInt(req.body.stock),
    description: req.body.description ? String(req.body.description).trim() : "",
    createdAt: new Date().toISOString(),
  };

  products.unshift(newProduct);
  res.status(201).json(newProduct);
});

/**
 * PUT /products/:id
 */
app.put("/products/:id", (req, res) => {
  const index = products.findIndex((p) => p.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Product not found." });

  const errors = validateProduct(req.body);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });

  products[index] = {
    ...products[index],
    name: String(req.body.name).trim(),
    category: String(req.body.category).trim(),
    price: parseFloat(Number(req.body.price).toFixed(2)),
    stock: parseInt(req.body.stock),
    description: req.body.description ? String(req.body.description).trim() : "",
    updatedAt: new Date().toISOString(),
  };

  res.json(products[index]);
});

/**
 * DELETE /products/:id
 */
app.delete("/products/:id", (req, res) => {
  const index = products.findIndex((p) => p.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Product not found." });

  const deleted = products.splice(index, 1)[0];
  res.json({ message: "Product deleted successfully.", product: deleted });
});

/**
 * GET /products/stats/summary
 */
app.get("/stats/summary", (req, res) => {
  const total = products.length;
  const totalValue = products.reduce((sum, p) => sum + p.price * p.stock, 0);
  const lowStock = products.filter((p) => p.stock < 20).length;
  const categories = [...new Set(products.map((p) => p.category))].length;
  res.json({ total, totalValue: parseFloat(totalValue.toFixed(2)), lowStock, categories });
});

// ─── 404 Fallback ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.url} not found.` });
});

// ─── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀  Product API running at http://localhost:${PORT}`);
  console.log(`   GET    /products`);
  console.log(`   GET    /products/:id`);
  console.log(`   POST   /products`);
  console.log(`   PUT    /products/:id`);
  console.log(`   DELETE /products/:id`);
  console.log(`   GET    /stats/summary\n`);
});
