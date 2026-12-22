import { useContext, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import ProductCard from "../components/ProductCard";
import AmbientScene from "../components/AmbientScene";
import PageMotion from "../components/PageMotion";
import { CartContext } from "../context/CartContext";
import { getProductImage } from "../utils/productImage";

const fallbackProducts = [
  {
    _id: "1",
    name: "Royal Basmati Rice",
    description: "Fragrant long-grain rice perfect for daily meals and festive dishes.",
    price: 599,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1516684731961-8d1cbf0d0b9f?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "1a",
    name: "Sona Masoori Rice",
    description: "Light, fluffy rice ideal for regular family meals and biryani.",
    price: 529,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1604908556855-8d0f8b1c3d13?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "1b",
    name: "Brown Rice",
    description: "Whole-grain rice rich in fiber, nutrients, and a nutty flavor.",
    price: 459,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1604908556855-8d0f8b1c3d13?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "1d",
    name: "HMT Rice",
    description: "A light, aromatic variety suited to everyday meals.",
    price: 549,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1586201375761-83865001f7d?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "1e",
    name: "Samba Masuri Rice",
    description: "Medium-grain rice with a soft texture for daily cooking.",
    price: 529,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1604908556855-8d0f8b1c3d13?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "1f",
    name: "Swarna Rice",
    description: "Everyday rice with a satisfying texture for family meals.",
    price: 479,
    category: "Rice",
    image: "https://images.unsplash.com/photo-1586201375761-83865001f7d?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2",
    name: "Organic Red Lentils",
    description: "Protein-rich lentils ideal for soups, curries, and hearty bowls.",
    price: 329,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1574484284002-952d924569dd?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2a",
    name: "Brown Lentils",
    description: "Earthy whole lentils that hold their shape in soups and salads.",
    price: 319,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1574484284002-952d924569dd?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2b",
    name: "Green Lentils",
    description: "Firm, peppery lentils suited to curries, salads, and side dishes.",
    price: 339,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1574484284002-952d924569dd?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2c",
    name: "Kabuli Chana",
    description: "Creamy chickpeas for curries, hummus, and hearty salads.",
    price: 289,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1519098053891-0c8f18f3fdbb?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2d",
    name: "Desi Chana",
    description: "Small, nutty chickpeas commonly used in traditional curries.",
    price: 279,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1519098053891-0c8f18f3fdbb?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2e",
    name: "Chana Dal",
    description: "Split and polished chickpeas for dals, soups, and savory snacks.",
    price: 269,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2f",
    name: "Kidney Beans",
    description: "Rich, firm kidney beans for rajma, soups, and bean bowls.",
    price: 349,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2g",
    name: "Black Beans",
    description: "Nutritious black beans for curries, salads, and rice bowls.",
    price: 359,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2h",
    name: "Pinto Beans",
    description: "Creamy pinto beans suited to soups, stews, and fillings.",
    price: 349,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2i",
    name: "Black-Eyed Peas",
    description: "Mild, versatile peas for salads, curries, and wholesome meals.",
    price: 299,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2j",
    name: "Toor Dal",
    description: "Popular yellow split pigeon peas for comforting everyday dals.",
    price: 289,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2k",
    name: "Moong Dal",
    description: "Easy-to-digest split green gram for light dals and khichdi.",
    price: 299,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "2l",
    name: "Urad Dal",
    description: "Creamy black gram dal used in dals, idli, and dosa batter.",
    price: 309,
    category: "Pulses",
    image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3",
    name: "Fresh Bananas",
    description: "Naturally sweet bananas packed with potassium and energy.",
    price: 199,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3a",
    name: "Citrus Oranges",
    description: "Juicy oranges with a bright flavor and refreshing sweetness.",
    price: 349,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3b",
    name: "Red Apples",
    description: "Crisp, juicy apples with naturally sweet and tangy notes.",
    price: 429,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3c",
    name: "Alphonso Mangoes",
    description: "Premium seasonal mangoes known for rich aroma and sweetness.",
    price: 699,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3d",
    name: "Fresh Papaya",
    description: "Sweet, soft papaya packed with digestive enzymes and vitamins.",
    price: 299,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1617112848923-cc2234396a8c?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3e",
    name: "Fresh Pineapple",
    description: "Juicy tropical pineapple with a bright sweet-tart flavor.",
    price: 399,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1550258987-190a2d41a8ba?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3f",
    name: "Seedless Grapes",
    description: "Crunchy seedless grapes for snacks, desserts, and salads.",
    price: 349,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1537640538966-79f369143f8f?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3g",
    name: "Strawberries",
    description: "Fresh strawberries with a naturally sweet and juicy flavor.",
    price: 449,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3h",
    name: "Green Kiwi",
    description: "Tangy green kiwi rich in vitamin C and natural sweetness.",
    price: 499,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1585059895524-72359e06133a?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3i",
    name: "Pomegranate",
    description: "Ruby-red pomegranate arils packed with juice and antioxidants.",
    price: 399,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1541344999736-83eca272f6fc?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3j",
    name: "Pink Guava",
    description: "Fragrant pink guava with soft flesh and a refreshing finish.",
    price: 249,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1536511132770-e5058c7e8c8b?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3k",
    name: "Sweet Lime",
    description: "Mildly sweet citrus fruit ideal for fresh juice and snacks.",
    price: 299,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1590502593747-42a996133562?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3l",
    name: "Tender Coconut",
    description: "Fresh tender coconut with naturally sweet hydrating water.",
    price: 349,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1580984969071-a8da565e5f5b?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "3m",
    name: "Watermelon",
    description: "Refreshing, juicy watermelon slices for a cooling fruit snack.",
    price: 279,
    category: "Fruit",
    image: "https://images.unsplash.com/photo-1563114773-84221bd62daa?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "4",
    name: "Farm Spinach",
    description: "Tender spinach leaves perfect for smoothies, curries, and salads.",
    price: 249,
    category: "Vegetables",
    image: "https://images.unsplash.com/photo-1576045051382-3c5e9e9d7e55?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "4a",
    name: "Organic Carrots",
    description: "Sweet and crunchy carrots harvested fresh for everyday cooking.",
    price: 219,
    category: "Vegetables",
    image: "https://images.unsplash.com/photo-1445282768818-728615cc910a?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "4b",
    name: "Baby Potatoes",
    description: "Small, buttery potatoes great for roasting and pan-frying.",
    price: 279,
    category: "Vegetables",
    image: "https://images.unsplash.com/photo-1518977676601-b53f82aba656?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "4c",
    name: "Bell Peppers",
    description: "Crunchy capsicum for colorful curries, salads, and roasting.",
    price: 259,
    category: "Vegetables",
    image: "https://images.unsplash.com/photo-1550258987-190a2d41a8ba?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "5",
    name: "Cold Pressed Groundnut Oil",
    description: "Rich in aroma and perfect for everyday cooking and tadka.",
    price: 499,
    category: "Oils",
    image: "https://images.unsplash.com/photo-1474978528675-4a50a4508dc3?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "5a",
    name: "Virgin Coconut Oil",
    description: "Smooth, flavorful oil for cooking and wellness routines.",
    price: 579,
    category: "Oils",
    image: "https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "5b",
    name: "Sesame Oil",
    description: "Traditional sesame oil with a deep, nutty flavor.",
    price: 549,
    category: "Oils",
    image: "https://images.unsplash.com/photo-1600335895229-6f7d0f5f7d2e?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "5c",
    name: "Extra Virgin Olive Oil",
    description: "Smooth olive oil for dressings, cooking, and finishing dishes.",
    price: 699,
    category: "Oils",
    image: "https://images.unsplash.com/photo-1528747045269-390fe33c19f2?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "5d",
    name: "Sunflower Oil",
    description: "Light everyday cooking oil with a clean, mild flavor.",
    price: 449,
    category: "Oils",
    image: "https://images.unsplash.com/photo-1474978528675-4a50a4508dc3?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "6",
    name: "Farm Fresh Milk",
    description: "Creamy, naturally rich milk from trusted local farms.",
    price: 269,
    category: "Dairy",
    image: "https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "6a",
    name: "Organic Paneer",
    description: "Soft and protein-packed paneer for curries and snacks.",
    price: 399,
    category: "Dairy",
    image: "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "6b",
    name: "A2 Cow Ghee",
    description: "Pure, aromatic ghee rich in taste and nutrition.",
    price: 649,
    category: "Dairy",
    image: "https://images.unsplash.com/photo-1589987607560-6059e79a6a58?auto=format&fit=crop&w=800&q=80",
  },
  {
    _id: "6c",
    name: "Fresh Curd",
    description: "Slow-set curd for smoothies, meals, and healthy bowls.",
    price: 239,
    category: "Dairy",
    image: "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=800&q=80",
  },
];

export default function Storefront() {
  const { addToCart } = useContext(CartContext);
  const [products, setProducts] = useState(fallbackProducts);
  const categories = ["Rice", "Fruit", "Pulses", "Oils", "Dairy", "Vegetables"];
  const [activeCategory, setActiveCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const reduceMotion = useReducedMotion();
  const [timeLeft, setTimeLeft] = useState("03:20:45");
  const [activeDealIndex, setActiveDealIndex] = useState(0);

  const deals = [
    {
      title: "Today's Best Deal",
      subtitle: "Up to 50% off on organic staples",
      accent: "#1d8f56",
      product: "Rice & Pulses",
    },
    {
      title: "Fresh Harvest Pickup",
      subtitle: "Free delivery on vegetables & fruits",
      accent: "#ff8a00",
      product: "Farm Fresh",
    },
    {
      title: "Dairy Delight",
      subtitle: "Save on milk, paneer & curd",
      accent: "#4a7ff5",
      product: "Healthy Dairy",
    },
  ];

  useEffect(() => {
    const dealTimer = setInterval(() => {
      setActiveDealIndex((index) => (index + 1) % deals.length);
    }, 5000);

    return () => clearInterval(dealTimer);
  }, [deals.length]);

  useEffect(() => {
    const timer = setInterval(() => {
      const [hours, minutes, seconds] = timeLeft.split(":").map(Number);
      let totalSeconds = hours * 3600 + minutes * 60 + seconds;

      if (totalSeconds <= 1) {
        setActiveDealIndex((prev) => (prev + 1) % deals.length);
        totalSeconds = 3 * 3600 + 20 * 60 + 45;
      } else {
        totalSeconds -= 1;
      }

      const nextHours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
      const nextMinutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
      const nextSeconds = String(totalSeconds % 60).padStart(2, "0");
      setTimeLeft(`${nextHours}:${nextMinutes}:${nextSeconds}`);
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, deals.length]);

  const offerCards = [
    { label: "Rice & Grains", value: "Up to 40% OFF", tag: "Today" },
    { label: "Fresh Fruits", value: "Buy 1 Get 1", tag: "Hot" },
    { label: "Organic Oils", value: "Flat ₹150 Off", tag: "New" },
    { label: "Dairy Picks", value: "Combo Saver", tag: "Best Value" },
  ];

  useEffect(() => {
    fetch("/api/products")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const apiNames = new Set(data.map((product) => String(product.name || "").trim().toLowerCase()));
          setProducts([...data, ...fallbackProducts.filter((product) => !apiNames.has(String(product.name || "").trim().toLowerCase()))]);
        } else {
          setProducts(fallbackProducts);
        }
      })
      .catch(() => setProducts(fallbackProducts))
      .finally(() => setLoadingProducts(false));
  }, []);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory =
        activeCategory === "All" ||
        String(product.category || "").toLowerCase() === activeCategory.toLowerCase();
      const matchesSearch =
        !query ||
        `${product.name || ""} ${product.category || ""} ${product.description || ""}`
          .toLowerCase()
          .includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [products, activeCategory, search]);

  useEffect(() => {
    const elements = document.querySelectorAll(".reveal-on-scroll:not(.is-visible)");

    if (!("IntersectionObserver" in window)) {
      elements.forEach((element) => element.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries, currentObserver) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            currentObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -32px 0px" },
    );

    elements.forEach((element, index) => {
      element.style.setProperty("--reveal-delay", `${Math.min(index * 55, 330)}ms`);
      observer.observe(element);
    });

    return () => observer.disconnect();
  }, [products.length]);

  return (
    <PageMotion>
    <div className="storefront-shell">
      <Navbar />
      <main className="storefront-main">
        <div className="top-spotlight">
          <section className="hero-section storefront-hero">
            <div className="hero-copy-column">
              <span className="hero-eyebrow">
                <span className="hero-status-dot" />
                Fresh from local farms
              </span>
              <h2 className="hero-title">
                Good food.
                <br />
                <em>Better days.</em>
              </h2>
              <p className="hero-copy">
                Seasonal produce, pantry favorites, and little things that make every meal feel good.
              </p>
              <div className="hero-tags">
                <span className="hero-tag">Organic produce</span>
                <span className="hero-tag">Same-day delivery</span>
                <span className="hero-tag">Local farmers</span>
              </div>
              <Link to="/category/vegetables" className="hero-cta">
                Shop the harvest <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <div className="hero-art" aria-hidden="true">
              <AmbientScene variant="produce" className="storefront-ambient-scene" />
              <div className="hero-art-orbit" />
              <div className="hero-art-core">
                <span>🥬</span>
                <span className="hero-art-fruit">🍊</span>
              </div>
              <span className="hero-art-spark hero-art-spark-one">✳</span>
              <span className="hero-art-spark hero-art-spark-two">✦</span>
              <div className="hero-float-card hero-float-card-top">
                <span className="hero-float-icon">✿</span>
                <span><strong>Picked today</strong><small>Fresh from the farm</small></span>
              </div>
              <div className="hero-float-card hero-float-card-bottom">
                <span className="hero-float-icon">↗</span>
                <span><strong>Good things grow</strong><small>Shop local, eat well</small></span>
              </div>
            </div>
          </section>

          <section className="daily-deals-panel reveal-on-scroll">
            <div className="deal-panel-header">
              <div>
                <span className="deal-kicker">✦ Daily deals</span>
                <h2>Fresh picks, better prices.</h2>
              </div>
              <div className="deal-countdown"><span /> Ends in {timeLeft}</div>
            </div>

            <div className="daily-deal-viewport" aria-roledescription="carousel" aria-label="Daily deals">
              <div className="daily-deal-track" style={{ transform: `translateX(-${activeDealIndex * 100}%)` }}>
                {deals.map((deal, index) => (
                  <article
                    key={deal.title}
                    className="daily-deal-slide"
                    aria-hidden={index !== activeDealIndex}
                    style={{ background: deal.accent }}
                  >
                    <div className="daily-deal-shine" />
                    <div className="daily-deal-copy">
                      <div className="daily-deal-category">{deal.product}</div>
                      <h4>{deal.title}</h4>
                      <p>{deal.subtitle}</p>
                    </div>
                    <div className="daily-deal-footer">
                      <span className="daily-deal-live">Live offer</span>
                      <span className="daily-deal-price">₹{deal.subtitle.includes("50%") ? "599" : "399"}</span>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            <div className="deal-selector">
              {deals.map((deal, index) => {
                const isActive = index === activeDealIndex;
                return (
                  <button
                    key={deal.title}
                    type="button"
                    onClick={() => setActiveDealIndex(index)}
                    aria-pressed={isActive}
                    className={`deal-selector-button${isActive ? " is-active" : ""}`}
                  >
                    <span>{deal.product}</span>
                    <strong>{deal.title}</strong>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="category-rail reveal-on-scroll">
          <motion.button
            type="button"
            layout
            className={`badge-pill category-link${activeCategory === "All" ? " is-active" : ""}`}
            onClick={() => setActiveCategory("All")}
            aria-pressed={activeCategory === "All"}
            whileHover={reduceMotion ? undefined : { y: -3 }}
          >
            All picks
          </motion.button>
          {categories.map((category) => (
            <span className="category-pill-group" key={category}>
              <motion.button
                type="button"
                layout
                className={`badge-pill category-link${activeCategory === category ? " is-active" : ""}`}
                onClick={() => setActiveCategory(category)}
                aria-pressed={activeCategory === category}
                whileHover={reduceMotion ? undefined : { y: -3 }}
              >
                {category}
              </motion.button>
              <Link
                to={`/category/${category.toLowerCase()}`}
                className="category-route-link"
                aria-label={`Open ${category} collection`}
                title={`Open ${category} collection`}
              >
                ↗
              </Link>
            </span>
          ))}
        </div>

        <div className="content-grid reveal-on-scroll">
          <div className="products-panel">
            <div className="section-header">
              <div>
                <h3 className="section-title">Featured products</h3>
                <span className="section-subtitle">
                  {filteredProducts.length} fresh pick{filteredProducts.length === 1 ? "" : "s"} for your weekly reset.
                </span>
              </div>
              <span className="badge-pill">New this week</span>
            </div>
            <label className="store-search">
              <span className="sr-only">Search products</span>
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search fresh produce..."
              />
              {search && (
                <button type="button" onClick={() => setSearch("")} aria-label="Clear search">
                  Clear
                </button>
              )}
            </label>
            <div className="product-grid">
              {loadingProducts ? (
                Array.from({ length: 8 }, (_, index) => (
                  <div className="product-skeleton" key={`product-skeleton-${index}`} aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                ))
              ) : (
                <AnimatePresence mode="popLayout">
                  {filteredProducts.map((product) => (
                    <motion.div
                      key={product._id || product.name}
                      layout
                      initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduceMotion ? undefined : { opacity: 0, scale: 0.96 }}
                      transition={{ duration: reduceMotion ? 0 : 0.24 }}
                    >
                      <ProductCard product={product} reveal onQuickView={setQuickViewProduct} />
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
              {!loadingProducts && filteredProducts.length === 0 && (
                <div className="cart-empty search-empty">No products match that search. Try another name or category.</div>
              )}
            </div>
          </div>
        </div>

        <AnimatePresence>
          {quickViewProduct && (
            <motion.div
              className="quick-view-backdrop"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0 }}
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setQuickViewProduct(null);
              }}
            >
              <motion.aside
                className="quick-view-drawer"
                role="dialog"
                aria-modal="true"
                aria-labelledby="quick-view-title"
                initial={reduceMotion ? false : { x: 36, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={reduceMotion ? undefined : { x: 36, opacity: 0 }}
                transition={{ type: "spring", stiffness: 280, damping: 28 }}
              >
                <button
                  type="button"
                  className="quick-view-close"
                  onClick={() => setQuickViewProduct(null)}
                  aria-label="Close quick view"
                >
                  ×
                </button>
                <img
                  src={getProductImage(quickViewProduct)}
                  alt={quickViewProduct.name}
                  onError={(event) => {
                    event.currentTarget.src = "/images/products/carrots.jpg";
                  }}
                />
                <span className="category-badge">{quickViewProduct.category || "Harvest"}</span>
                <h2 id="quick-view-title">{quickViewProduct.name}</h2>
                <p>{quickViewProduct.description}</p>
                <div className="quick-view-footer">
                  <strong>
                    {new Intl.NumberFormat("en-IN", {
                      style: "currency",
                      currency: "INR",
                      maximumFractionDigits: 0,
                    }).format(Number(quickViewProduct.price))}
                  </strong>
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => {
                      addToCart(quickViewProduct);
                      setQuickViewProduct(null);
                    }}
                  >
                    Add to cart
                  </button>
                </div>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        <footer
          className="storefront-footer reveal-on-scroll"
          style={{
            marginTop: "30px",
            background: "linear-gradient(135deg, #173626 0%, #0f271c 100%)",
            color: "#edf5ee",
            borderRadius: "28px 28px 0 0",
            padding: "28px 28px 20px",
            boxShadow: "0 -18px 35px rgba(18, 41, 28, 0.12)",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              marginBottom: "26px",
            }}
          >
            {[
              { icon: "🔒", label: "Secure Payment" },
              { icon: "🚚", label: "Fast Delivery" },
              { icon: "✅", label: "Fresh Guarantee" },
              { icon: "💬", label: "24/7 Support" },
            ].map((badge) => (
              <div
                key={badge.label}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: "999px",
                  padding: "8px 14px",
                  fontSize: "0.8rem",
                  fontWeight: 700,
                  color: "#edf5ee",
                }}
              >
                <span>{badge.icon}</span>
                <span>{badge.label}</span>
              </div>
            ))}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.4fr 1fr 1fr 1fr 1.2fr",
              gap: "24px",
              alignItems: "start",
            }}
          >
            <div style={{ paddingRight: "8px" }}>
              <div style={{ fontSize: "1.3rem", fontWeight: 900, letterSpacing: "0.04em", marginBottom: "12px" }}>
                PureHarvest
              </div>
              <p style={{ margin: 0, lineHeight: 1.8, color: "#dfeee2", maxWidth: "360px" }}>
                Fresh, organic groceries sourced from trusted farms and delivered with care, quality, and convenience.
              </p>

              <div style={{ marginTop: "18px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
                {[
                  "Organic",
                  "Same-day",
                  "Local farms",
                ].map((item) => (
                  <span
                    key={item}
                    style={{
                      background: "rgba(255,255,255,0.08)",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: "999px",
                      padding: "7px 12px",
                      fontSize: "0.76rem",
                      fontWeight: 700,
                      color: "#edf5ee",
                    }}
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: "0.82rem", fontWeight: 800, marginBottom: "12px", letterSpacing: "0.08em", textTransform: "uppercase", color: "#f3f9ed" }}>
                Quick links
              </div>
              <div style={{ display: "grid", gap: "10px", color: "#dfeee2" }}>
                {[
                  "Home",
                  "Shop by category",
                  "Daily deals",
                  "Delivery info",
                  "Support center",
                ].map((link) => (
                  <div
                    key={link}
                    style={{
                      cursor: "pointer",
                      transition: "all 0.2s ease",
                      opacity: 0.95,
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
                    onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.95")}
                  >
                    {link}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: "0.82rem", fontWeight: 800, marginBottom: "12px", letterSpacing: "0.08em", textTransform: "uppercase", color: "#f3f9ed" }}>
                Contact
              </div>
              <div style={{ display: "grid", gap: "10px", color: "#dfeee2" }}>
                <div>📞 +91 98765 43210</div>
                <div>✉️ contact@pureharvest.com</div>
                <div>💬 support@pureharvest.com</div>
              </div>
            </div>

            <div>
              <div style={{ fontSize: "0.82rem", fontWeight: 800, marginBottom: "12px", letterSpacing: "0.08em", textTransform: "uppercase", color: "#f3f9ed" }}>
                Follow us
              </div>
              <div style={{ display: "grid", gap: "10px", color: "#dfeee2" }}>
                {[
                  "Instagram",
                  "Facebook",
                  "WhatsApp",
                  "YouTube",
                ].map((social) => (
                  <div key={social} style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span style={{ display: "inline-flex", width: "22px", height: "22px", borderRadius: "50%", background: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center", fontSize: "0.75rem" }}>
                      •
                    </span>
                    <span>{social}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: "0.82rem", fontWeight: 800, marginBottom: "12px", letterSpacing: "0.08em", textTransform: "uppercase", color: "#f3f9ed" }}>
                Newsletter
              </div>
              <div style={{ display: "grid", gap: "12px" }}>
                <div style={{ color: "#dfeee2", lineHeight: 1.7 }}>
                  Get fresh offers and farm updates in your inbox.
                </div>
                <div style={{ display: "flex", gap: "8px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "14px", padding: "8px 8px 8px 14px" }}>
                  <input
                    type="email"
                    aria-label="Email address for newsletter"
                    placeholder="Your email"
                    style={{
                      flex: 1,
                      background: "transparent",
                      border: "none",
                      outline: "none",
                      color: "#edf5ee",
                      fontSize: "0.9rem",
                    }}
                  />
                  <button
                    type="button"
                    style={{
                      border: "none",
                      background: "#f4b942",
                      color: "#173626",
                      borderRadius: "10px",
                      padding: "10px 14px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    Join
                  </button>
                </div>
                <div style={{ display: "flex", gap: "10px", marginTop: "4px", flexWrap: "wrap" }}>
                  {[
                    "App Store",
                    "Google Play",
                  ].map((store) => (
                    <div
                      key={store}
                      style={{
                        background: "rgba(255,255,255,0.08)",
                        border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: "10px",
                        padding: "8px 12px",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        color: "#edf5ee",
                      }}
                    >
                      {store}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div style={{ marginTop: "22px", paddingTop: "18px", borderTop: "1px solid rgba(255,255,255,0.15)", color: "#dfeee2" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
              <div>📍 PureHarvest Foods Pvt. Ltd., 22 Green Valley Road, Madhapur, Hyderabad, Telangana 500081</div>
              <div>© 2026 PureHarvest. All rights reserved. Developed and owned by Tulugu Nikhil.</div>
            </div>
          </div>
        </footer>
      </main>
    </div>
    </PageMotion>
  );
}
