const Product = require("../models/Product");
const Order = require("../models/Order");

const normalizeProductName = (name) => String(name || "").trim().toLowerCase();

const getPurchaseCounts = async () => {
  if (Order.db.readyState !== 1) return { byId: new Map(), byName: new Map() };

  const purchaseStats = await Order.aggregate([
    { $unwind: "$items" },
    {
      $group: {
        _id: { productId: "$items.productId", name: "$items.name" },
        unitsPurchased: { $sum: { $ifNull: ["$items.quantity", 1] } },
      },
    },
  ]);
  const byId = new Map();
  const byName = new Map();

  for (const stat of purchaseStats) {
    if (stat._id.productId) {
      byId.set(stat._id.productId, (byId.get(stat._id.productId) || 0) + stat.unitsPurchased);
    }
    const name = normalizeProductName(stat._id.name);
    if (name) byName.set(name, (byName.get(name) || 0) + stat.unitsPurchased);
  }

  return { byId, byName };
};

const includePurchaseCounts = (products, purchaseCounts) =>
  products.map((product) => {
    const item = typeof product.toObject === "function" ? product.toObject() : product;
    const id = String(item._id || "");
    const purchaseCount = purchaseCounts.byId.get(id) || purchaseCounts.byName.get(normalizeProductName(item.name)) || 0;
    return { ...item, purchaseCount };
  });

const fallbackProducts = [
  {
    _id: "sample-1",
    name: "Royal Basmati Rice",
    description: "Fragrant long-grain rice perfect for daily meals and festive dishes.",
    price: 599,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1516684731961-8d1cbf0d0b9f?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-1a",
    name: "Sona Masoori Rice",
    description: "Light, fluffy rice ideal for regular family meals and biryani.",
    price: 529,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1586201375761-83865001f7d?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-1b",
    name: "Brown Rice",
    description: "Whole-grain rice rich in fiber, nutrients, and a nutty flavor.",
    price: 459,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1604908556855-8d0f8b1c3d13?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-1d",
    name: "HMT Rice",
    description: "A light, aromatic variety suited to everyday meals.",
    price: 549,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1586201375761-83865001f7d?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-1e",
    name: "Samba Masuri Rice",
    description: "Medium-grain rice with a soft texture for daily cooking.",
    price: 529,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1604908556855-8d0f8b1c3d13?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-1f",
    name: "Swarna Rice",
    description: "Everyday rice with a satisfying texture for family meals.",
    price: 479,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1586201375761-83865001f7d?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2",
    name: "Organic Red Lentils",
    description: "Protein-rich lentils ideal for soups, curries, and hearty bowls.",
    price: 329,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1574484284002-952d924569dd?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2a",
    name: "Brown Lentils",
    description: "Earthy whole lentils that hold their shape in soups and salads.",
    price: 319,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1574484284002-952d924569dd?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2b",
    name: "Green Lentils",
    description: "Firm, peppery lentils suited to curries, salads, and side dishes.",
    price: 339,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1574484284002-952d924569dd?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2c",
    name: "Kabuli Chana",
    description: "Creamy chickpeas for curries, hummus, and hearty salads.",
    price: 289,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1519098053891-0c8f18f3fdbb?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2d",
    name: "Desi Chana",
    description: "Small, nutty chickpeas commonly used in traditional curries.",
    price: 279,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1519098053891-0c8f18f3fdbb?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2e",
    name: "Chana Dal",
    description: "Split and polished chickpeas for dals, soups, and savory snacks.",
    price: 269,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2f",
    name: "Kidney Beans",
    description: "Rich, firm kidney beans for rajma, soups, and bean bowls.",
    price: 349,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2g",
    name: "Black Beans",
    description: "Nutritious black beans for curries, salads, and rice bowls.",
    price: 359,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2h",
    name: "Pinto Beans",
    description: "Creamy pinto beans suited to soups, stews, and fillings.",
    price: 349,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2i",
    name: "Black-Eyed Peas",
    description: "Mild, versatile peas for salads, curries, and wholesome meals.",
    price: 299,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2j",
    name: "Toor Dal",
    description: "Popular yellow split pigeon peas for comforting everyday dals.",
    price: 289,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2k",
    name: "Moong Dal",
    description: "Easy-to-digest split green gram for light dals and khichdi.",
    price: 299,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-2l",
    name: "Urad Dal",
    description: "Creamy black gram dal used in dals, idli, and dosa batter.",
    price: 309,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3",
    name: "Fresh Bananas",
    description: "Naturally sweet bananas packed with potassium and energy.",
    price: 199,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3a",
    name: "Citrus Oranges",
    description: "Juicy oranges with a bright flavor and refreshing sweetness.",
    price: 349,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3b",
    name: "Red Apples",
    description: "Crisp, juicy apples with naturally sweet and tangy notes.",
    price: 429,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1567306226416-28f0efdc88ce?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3c",
    name: "Alphonso Mangoes",
    description: "Premium seasonal mangoes known for rich aroma and sweetness.",
    price: 699,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3d",
    name: "Fresh Papaya",
    description: "Sweet, soft papaya packed with digestive enzymes and vitamins.",
    price: 299,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1617112848923-cc2234396a8c?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3e",
    name: "Fresh Pineapple",
    description: "Juicy tropical pineapple with a bright sweet-tart flavor.",
    price: 399,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1550258987-190a2d41a8ba?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3f",
    name: "Seedless Grapes",
    description: "Crunchy seedless grapes for snacks, desserts, and salads.",
    price: 349,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1537640538966-79f369143f8f?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3g",
    name: "Strawberries",
    description: "Fresh strawberries with a naturally sweet and juicy flavor.",
    price: 449,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3h",
    name: "Green Kiwi",
    description: "Tangy green kiwi rich in vitamin C and natural sweetness.",
    price: 499,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1585059895524-72359e06133a?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3i",
    name: "Pomegranate",
    description: "Ruby-red pomegranate arils packed with juice and antioxidants.",
    price: 399,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1541344999736-83eca272f6fc?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3j",
    name: "Pink Guava",
    description: "Fragrant pink guava with soft flesh and a refreshing finish.",
    price: 249,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1536511132770-e5058c7e8c8b?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3k",
    name: "Sweet Lime",
    description: "Mildly sweet citrus fruit ideal for fresh juice and snacks.",
    price: 299,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1590502593747-42a996133562?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3l",
    name: "Tender Coconut",
    description: "Fresh tender coconut with naturally sweet hydrating water.",
    price: 349,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1580984969071-a8da565e5f5b?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-3m",
    name: "Watermelon",
    description: "Refreshing, juicy watermelon slices for a cooling fruit snack.",
    price: 279,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1563114773-84221bd62daa?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-4",
    name: "Farm Spinach",
    description: "Tender spinach leaves perfect for smoothies, curries, and salads.",
    price: 249,
    category: "Vegetables",
    image: "https://images.unsplash.com/photo-1576045051382-3c5e9e9d7e55?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-4a",
    name: "Organic Carrots",
    description: "Sweet and crunchy carrots harvested fresh for everyday cooking.",
    price: 219,
    category: "Vegetables",
    image: "https://images.unsplash.com/photo-1445282768818-728615cc910a?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-4b",
    name: "Baby Potatoes",
    description: "Small, buttery potatoes great for roasting and pan-frying.",
    price: 279,
    category: "Vegetables",
    image: "https://images.unsplash.com/photo-1518977676601-b53f82aba656?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-4c",
    name: "Bell Peppers",
    description: "Crunchy capsicum for colorful curries, salads, and roasting.",
    price: 259,
    category: "Vegetables",
    image: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-5",
    name: "Cold Pressed Groundnut Oil",
    description: "Rich in aroma and perfect for everyday cooking and tadka.",
    price: 499,
    category: "Oils",
    image: "https://images.unsplash.com/photo-1474978528675-4a50a4508dc3?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-5a",
    name: "Virgin Coconut Oil",
    description: "Smooth, flavorful oil for cooking and wellness routines.",
    price: 579,
    category: "Oils",
    image: "https://images.unsplash.com/photo-1620287341056-49a2f1ab2fdc?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-5b",
    name: "Sesame Oil",
    description: "Traditional sesame oil with a deep, nutty flavor.",
    price: 549,
    category: "Oils",
    image: "https://images.unsplash.com/photo-1600335895229-6f7d0f5f7d2e?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-5c",
    name: "Extra Virgin Olive Oil",
    description: "Smooth olive oil for dressings, cooking, and finishing dishes.",
    price: 699,
    category: "Oils",
    image: "https://images.unsplash.com/photo-1528747045269-390fe33c19f2?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-5d",
    name: "Sunflower Oil",
    description: "Light everyday cooking oil with a clean, mild flavor.",
    price: 449,
    category: "Oils",
    image: "https://images.unsplash.com/photo-1474978528675-4a50a4508dc3?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-6",
    name: "Farm Fresh Milk",
    description: "Creamy, naturally rich milk from trusted local farms.",
    price: 269,
    category: "Dairy",
    image: "https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-6a",
    name: "Organic Paneer",
    description: "Soft and protein-packed paneer for curries and snacks.",
    price: 399,
    category: "Dairy",
    image: "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-6b",
    name: "A2 Cow Ghee",
    description: "Pure, aromatic ghee rich in taste and nutrition.",
    price: 649,
    category: "Dairy",
    image: "https://images.unsplash.com/photo-1628088305723-7a2d4d0a5fd8?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "sample-6c",
    name: "Fresh Curd",
    description: "Slow-set curd for smoothies, meals, and healthy bowls.",
    price: 239,
    category: "Dairy",
    image: "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=800&q=80",
  },
];

exports.fallbackProducts = fallbackProducts;

exports.getProducts = async (req, res) => {
  try {
    const purchaseCounts = await getPurchaseCounts();
    const products = await Product.find().sort({ createdAt: -1 });
    if (products.length === 0) {
      return res.json(includePurchaseCounts(fallbackProducts, purchaseCounts));
    }
    const normalizeName = (name) => String(name || "").toLowerCase().replace(/\b(cold pressed|extra virgin|virgin)\b/g, "").replace(/\s+/g, " ").trim();
    const existingNames = new Set(products.map((product) => normalizeName(product.name)));
    const missingDefaultProducts = fallbackProducts.filter((product) =>
      ["Rice", "Pulses", "Fruit", "Oils"].includes(product.category) && !existingNames.has(normalizeName(product.name))
    );
    res.json(includePurchaseCounts([...products, ...missingDefaultProducts], purchaseCounts));
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

exports.getMyProducts = async (req, res) => {
  try {
    if (Product.db.readyState !== 1) {
      return res.status(503).json({ message: "Product storage is unavailable. Please try again later." });
    }

    const products = await Product.find({ sellerId: String(req.user.id) }).sort({ createdAt: -1 });
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.createProduct = async (req, res) => {
  try {
    const { name, price, mrp, gstRate, description, category, image, stock } = req.body;
    const numericPrice = Number(price);
    const numericStock = Number(stock ?? 0);
    const numericMrp = mrp === undefined || mrp === "" ? null : Number(mrp);
    const numericGstRate = gstRate === undefined || gstRate === "" ? null : Number(gstRate);
    if (!name?.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      return res.status(400).json({ message: "A product name and a price greater than zero are required." });
    }
    if (numericMrp !== null && (!Number.isFinite(numericMrp) || numericMrp < numericPrice)) {
      return res.status(400).json({ message: "List price must be greater than or equal to the selling price." });
    }
    if (numericGstRate !== null && (!Number.isFinite(numericGstRate) || numericGstRate < 0 || numericGstRate > 28)) {
      return res.status(400).json({ message: "GST rate must be between 0 and 28 percent." });
    }
    if (!Number.isInteger(numericStock) || numericStock < 0) {
      return res.status(400).json({ message: "Stock must be a whole number greater than or equal to zero." });
    }

    const product = await Product.create({
      name: name.trim(),
      price: numericPrice,
      mrp: numericMrp,
      gstRate: numericGstRate,
      description: description || "",
      category: category || "general",
      image: image || "",
      stock: numericStock,
      sellerId: req.user.role === "seller" ? String(req.user.id) : "",
    });
    res.status(201).json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.createProductsBulk = async (req, res) => {
  try {
    if (!Array.isArray(req.body.products) || req.body.products.length === 0) {
      return res.status(400).json({ message: "Add at least one product row." });
    }
    if (req.body.products.length > 500) {
      return res.status(400).json({ message: "A bulk upload can contain up to 500 products." });
    }

    const products = [];
    for (let index = 0; index < req.body.products.length; index += 1) {
      const row = req.body.products[index];
      const name = String(row.name || "").trim();
      const price = Number(row.price);
      const stock = Number(row.stock ?? 0);
      const mrp = row.mrp === undefined || row.mrp === "" ? null : Number(row.mrp);
      const gstRate = row.gstRate === undefined || row.gstRate === "" ? null : Number(row.gstRate);
      if (!name || !Number.isFinite(price) || price <= 0) {
        return res.status(400).json({ message: `Row ${index + 1}: name and a valid price are required.` });
      }
      if (mrp !== null && (!Number.isFinite(mrp) || mrp < price)) {
        return res.status(400).json({ message: `Row ${index + 1}: list price must be at least the selling price.` });
      }
      if (gstRate !== null && (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 28)) {
        return res.status(400).json({ message: `Row ${index + 1}: GST rate must be between 0 and 28 percent.` });
      }
      if (!Number.isInteger(stock) || stock < 0) {
        return res.status(400).json({ message: `Row ${index + 1}: quantity must be a whole number of zero or more.` });
      }
      products.push({
        name,
        price,
        mrp,
        gstRate,
        description: String(row.description || "").trim(),
        category: String(row.category || "general").trim(),
        image: String(row.image || "").trim(),
        stock,
        sellerId: req.user.role === "seller" ? String(req.user.id) : "",
      });
    }

    const created = await Product.insertMany(products);
    res.status(201).json(created);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.updateProduct = async (req, res) => {
  try {
    const updates = { ...req.body };
    delete updates.activeReservations;
    if (Object.prototype.hasOwnProperty.call(updates, "stock")) {
      const stock = Number(updates.stock);
      if (!Number.isInteger(stock) || stock < 0) {
        return res.status(400).json({ message: "Stock must be a whole number greater than or equal to zero." });
      }
      updates.stock = stock;
    }

    const product = await Product.findByIdAndUpdate(req.params.id, updates, { returnDocument: "after" });
    if (!product) return res.status(404).json({ message: "Product not found." });
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.deleteProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found." });
    res.json({ message: "Product deleted" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
