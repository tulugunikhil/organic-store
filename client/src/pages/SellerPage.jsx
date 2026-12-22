import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import { AuthContext } from "../context/AuthContext";

const sellerStats = [
  { label: "Active listings", value: "24" },
  { label: "Pending orders", value: "8" },
  { label: "Today's revenue", value: "₹18,400" },
  { label: "Stock health", value: "Good" },
];

export default function SellerPage() {
  const { user } = useContext(AuthContext);
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", category: "Rice", stock: "", price: "", mrp: "", gstRate: "" });
  const [bulkRows, setBulkRows] = useState([
    { name: "", category: "Rice", stock: "", price: "", description: "" },
  ]);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [csvText, setCsvText] = useState("");

  useEffect(() => {
    if (!user?.token || user.role !== "seller") {
      setProducts([]);
      setError("Sign in with a seller account to manage your products.");
      setProductsLoading(false);
      return;
    }

    setProductsLoading(true);
    fetch("/api/products/mine", {
      headers: { Authorization: `Bearer ${user.token}` },
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Could not load your products.");
        if (!Array.isArray(data)) throw new Error("Unexpected product data response.");
        setProducts(data);
        setError("");
      })
      .catch((loadError) => {
        setProducts([]);
        setError(loadError.message || "Could not load your products.");
      })
      .finally(() => setProductsLoading(false));
  }, [user?.token, user?.role]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user?.token || user.role !== "seller") {
      setError("Sign in with a seller account before adding products.");
      return;
    }

    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          name: form.name,
          category: form.category,
          stock: Number(form.stock),
          price: Number(form.price),
          mrp: form.mrp ? Number(form.mrp) : null,
          gstRate: form.gstRate === "" ? null : Number(form.gstRate),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not add the product.");

      setProducts((previous) => [data, ...previous]);
      setForm({ name: "", category: "Rice", stock: "", price: "", mrp: "", gstRate: "" });
    } catch (submitError) {
      setError(submitError.message || "Could not add the product.");
    } finally {
      setSaving(false);
    }
  };

  const updateBulkRow = (index, field, value) => {
    setBulkRows((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row));
  };

  const addBulkRow = () => {
    setBulkRows((rows) => [...rows, { name: "", category: "Rice", stock: "", price: "", description: "" }]);
  };

  const removeBulkRow = (index) => {
    setBulkRows((rows) => rows.length === 1 ? rows : rows.filter((_, rowIndex) => rowIndex !== index));
  };

  const parseCsv = (text) => {
    const lines = text.split(/\r?\n/).filter((line) => line.trim());
    if (lines.length === 0) return [];
    const parseLine = (line) => {
      const values = [];
      let value = "";
      let quoted = false;
      for (let index = 0; index < line.length; index += 1) {
        const character = line[index];
        if (character === '"' && line[index + 1] === '"') {
          value += '"';
          index += 1;
        } else if (character === '"') {
          quoted = !quoted;
        } else if (character === "," && !quoted) {
          values.push(value.trim());
          value = "";
        } else {
          value += character;
        }
      }
      values.push(value.trim());
      return values;
    };

    const rows = lines.map(parseLine);
    const first = rows[0].map((value) => value.toLowerCase().trim());
    const hasHeaders = ["name", "category", "stock", "quantity", "price", "description"].some((header) => first.includes(header));
    const dataRows = hasHeaders ? rows.slice(1) : rows;
    const headers = hasHeaders ? first : ["name", "category", "quantity", "price", "description"];

    return dataRows.map((values) => ({
      name: values[headers.indexOf("name")] || "",
      category: values[headers.indexOf("category")] || "Rice",
      stock: values[headers.indexOf("stock") >= 0 ? headers.indexOf("stock") : headers.indexOf("quantity")] || "",
      price: values[headers.indexOf("price")] || "",
      description: values[headers.indexOf("description")] || "",
    })).filter((row) => row.name || row.price || row.stock);
  };

  const importCsvText = () => {
    const imported = parseCsv(csvText);
    if (imported.length === 0) {
      setBulkError("Paste CSV rows such as: Name,Category,Quantity,Price,Description");
      return;
    }
    setBulkRows(imported);
    setBulkError("");
  };

  const handleCsvFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      setCsvText(text);
      const imported = parseCsv(text);
      if (imported.length === 0) {
        setBulkError("The CSV file does not contain any product rows.");
      } else {
        setBulkRows(imported);
        setBulkError("");
      }
    };
    reader.readAsText(file);
  };

  const handleBulkSubmit = async () => {
    if (!user?.token || user.role !== "seller") {
      setBulkError("Sign in with a seller account before saving products.");
      return;
    }
    const invalid = bulkRows.find((row) => !row.name.trim() || !Number.isFinite(Number(row.price)) || Number(row.price) <= 0 || !Number.isInteger(Number(row.stock)) || Number(row.stock) < 0);
    if (invalid) {
      setBulkError("Every row needs a name, quantity (0 or more), and price greater than zero.");
      return;
    }

    setBulkSaving(true);
    setBulkError("");
    try {
      const response = await fetch("/api/products/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({ products: bulkRows }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not save the products.");
      setProducts((previous) => [...data, ...previous]);
      setBulkRows([{ name: "", category: "Rice", stock: "", price: "", description: "" }]);
      setCsvText("");
    } catch (submitError) {
      setBulkError(submitError.message || "Could not save the products.");
    } finally {
      setBulkSaving(false);
    }
  };

  return (
    <div style={{ background: "linear-gradient(180deg, #f3f8ee 0%, #f9f5ee 100%)", minHeight: "100vh" }}>
      <Navbar />
      <main className="seller-page-main" style={{ maxWidth: "1200px", margin: "0 auto", padding: "28px 20px 40px" }}>
        <section className="seller-hero-layout" style={{ background: "linear-gradient(135deg, #1d7d48 0%, #3aa467 100%)", borderRadius: "26px", padding: "28px", boxShadow: "0 18px 42px rgba(24, 101, 51, 0.2)", display: "grid", gap: "20px", color: "white", marginBottom: "28px" }}>
          <div>
            <span style={{ display: "inline-block", background: "rgba(255,255,255,0.14)", color: "white", borderRadius: "999px", padding: "8px 12px", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", fontSize: "0.72rem" }}>
              Seller hub
            </span>
            <h2 style={{ margin: "14px 0 10px", fontSize: "2.3rem", lineHeight: 1.1 }}>
              Grow your organic business with smarter selling tools.
            </h2>
            <p style={{ margin: 0, color: "rgba(255,255,255,0.9)", fontSize: "1rem", lineHeight: 1.7 }}>
              Track inventory, monitor sales, and manage your listings from one dedicated seller workspace.
            </p>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "18px" }}>
              <span style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)", padding: "8px 10px", borderRadius: "999px", fontSize: "0.8rem" }}>Inventory updates</span>
              <span style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)", padding: "8px 10px", borderRadius: "999px", fontSize: "0.8rem" }}>Order tracking</span>
              <span style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)", padding: "8px 10px", borderRadius: "999px", fontSize: "0.8rem" }}>GST ready</span>
            </div>
          </div>

          <div style={{ background: "rgba(255,255,255,0.09)", border: "1px solid rgba(255,255,255,0.18)", borderRadius: "20px", padding: "18px" }}>
            <h3 style={{ marginTop: 0, marginBottom: "14px", fontSize: "1.1rem" }}>Seller profile</h3>
            <div style={{ display: "grid", gap: "12px" }}>
              <div>
                <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.08em", opacity: 0.8 }}>Seller name</div>
                <strong style={{ fontSize: "1.15rem" }}>{user?.name || "Seller"}</strong>
              </div>
              <div>
                <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.08em", opacity: 0.8 }}>GST number</div>
                <strong style={{ fontSize: "1.05rem" }}>{user?.gstNumber || "Not provided"}</strong>
              </div>
            </div>
          </div>
        </section>

        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px", marginBottom: "28px" }}>
          {sellerStats.map((item) => (
            <div key={item.label} style={{ background: "#fff", border: "1px solid #eaf0e7", borderRadius: "18px", padding: "18px", boxShadow: "0 12px 24px rgba(0,0,0,0.04)" }}>
              <div style={{ color: "#5f6b61", fontSize: "0.72rem", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase" }}>{item.label}</div>
              <div style={{ marginTop: "12px", fontSize: "1.8rem", fontWeight: 800, color: "#173626" }}>{item.value}</div>
            </div>
          ))}
        </section>

        <section className="seller-workspace-layout" style={{ display: "grid", gap: "20px" }}>
          <div style={{ background: "#fff", border: "1px solid #ebefe9", borderRadius: "20px", padding: "20px", boxShadow: "0 12px 24px rgba(0,0,0,0.04)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "16px" }}>
              <div>
                <h3 style={{ margin: 0, color: "#173626", fontSize: "1.2rem" }}>Your products</h3>
                <span style={{ color: "#5f6b61", fontSize: "0.88rem" }}>Keep your catalog fresh and accurate.</span>
              </div>
              <Link to="/" className="secondary-btn" style={{ textDecoration: "none" }}>
                View storefront
              </Link>
            </div>

            <div style={{ display: "grid", gap: "12px" }}>
              {productsLoading && <p>Loading your products...</p>}
              {!productsLoading && !error && products.length === 0 && <p>You have not added any products yet.</p>}
              {products.map((item) => (
                <div key={item._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 16px", border: "1px solid #edf2ea", borderRadius: "14px", background: "#f9fbf7" }}>
                  <div>
                    <strong style={{ display: "block", color: "#183323" }}>{item.name}</strong>
                    <span style={{ color: "#5f6b61", fontSize: "0.82rem" }}>{Number(item.stock) > 20 ? "In stock" : "Low stock"}</span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 700, color: "#183323" }}>{item.stock} units</div>
                    <div style={{ fontSize: "0.8rem", color: "#5f6b61" }}>₹{item.price}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ background: "#fff", border: "1px solid #ebefe9", borderRadius: "20px", padding: "20px", boxShadow: "0 12px 24px rgba(0,0,0,0.04)" }}>
            <h3 style={{ margin: "0 0 14px", color: "#173626", fontSize: "1.2rem" }}>Add product</h3>
            {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <input type="text" aria-label="Product name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Product name" required style={{ padding: "10px 12px", borderRadius: "12px", border: "1px solid #d7d7d7" }} />
              <select aria-label="Product category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} style={{ padding: "10px 12px", borderRadius: "12px", border: "1px solid #d7d7d7" }}>
                <option value="Rice">Rice</option>
                <option value="Fruit">Fruit</option>
                <option value="Pulses">Pulses</option>
                <option value="Oils">Oils</option>
                <option value="Dairy">Dairy</option>
                <option value="Vegetables">Vegetables</option>
              </select>
              <input type="number" aria-label="Product quantity" min="0" step="1" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} placeholder="Quantity" required style={{ padding: "10px 12px", borderRadius: "12px", border: "1px solid #d7d7d7" }} />
              <input type="number" aria-label="Product price" min="0.01" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="Price" required style={{ padding: "10px 12px", borderRadius: "12px", border: "1px solid #d7d7d7" }} />
              <input type="number" aria-label="Product list price" min="0.01" step="0.01" value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} placeholder="List price / MRP (optional)" style={{ padding: "10px 12px", borderRadius: "12px", border: "1px solid #d7d7d7" }} />
              <select aria-label="Product GST rate" value={form.gstRate} onChange={(e) => setForm({ ...form, gstRate: e.target.value })} style={{ padding: "10px 12px", borderRadius: "12px", border: "1px solid #d7d7d7" }}>
                <option value="">Use checkout default GST</option>
                {[0, 5, 12, 18, 28].map((rate) => <option value={rate} key={rate}>{rate}% GST</option>)}
              </select>
              <button type="submit" disabled={saving} className="primary-btn" style={{ width: "100%", marginTop: "4px" }}>{saving ? "Saving..." : "Save product"}</button>
            </form>
          </div>
        </section>

        <section style={{ background: "#fff", border: "1px solid #ebefe9", borderRadius: "20px", padding: "20px", boxShadow: "0 12px 24px rgba(0,0,0,0.04)", marginTop: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px", flexWrap: "wrap", marginBottom: "16px" }}>
            <div>
              <h3 style={{ margin: 0, color: "#173626", fontSize: "1.2rem" }}>Spreadsheet bulk entry</h3>
              <span style={{ color: "#5f6b61", fontSize: "0.88rem" }}>Paste rows, upload CSV, or enter multiple products at once.</span>
            </div>
            <label className="secondary-btn" style={{ cursor: "pointer", margin: 0 }}>
              Upload CSV
              <input type="file" aria-label="Upload product CSV" accept=".csv,text/csv" onChange={handleCsvFile} style={{ display: "none" }} />
            </label>
          </div>

          {bulkError && <p role="alert" style={{ color: "#b91c1c" }}>{bulkError}</p>}

          <textarea
            aria-label="Paste product CSV"
            value={csvText}
            onChange={(event) => setCsvText(event.target.value)}
            placeholder={"Name,Category,Quantity,Price,Description\nRed Lentils,Pulses,100,329,Protein-rich lentils"}
            rows={3}
            style={{ width: "100%", boxSizing: "border-box", resize: "vertical", padding: "10px 12px", borderRadius: "12px", border: "1px solid #d7d7d7", marginBottom: "10px", fontFamily: "monospace" }}
          />
          <button type="button" onClick={importCsvText} className="secondary-btn" style={{ marginBottom: "16px" }}>Import pasted CSV</button>

          <div style={{ overflowX: "auto", border: "1px solid #edf2ea", borderRadius: "14px" }}>
            <table style={{ width: "100%", minWidth: "850px", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f4f8f1", textAlign: "left" }}>
                  {["Product", "Category", "Quantity", "Price (₹)", "Description", ""].map((heading) => (
                    <th key={heading || "actions"} style={{ padding: "10px", color: "#536259", fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bulkRows.map((row, index) => (
                  <tr key={index}>
                    <td style={{ padding: "8px" }}><input aria-label={`Product name row ${index + 1}`} value={row.name} onChange={(event) => updateBulkRow(index, "name", event.target.value)} placeholder="Product name" style={{ width: "180px", padding: "8px", borderRadius: "8px", border: "1px solid #d7d7d7" }} /></td>
                    <td style={{ padding: "8px" }}>
                      <select aria-label={`Product category row ${index + 1}`} value={row.category} onChange={(event) => updateBulkRow(index, "category", event.target.value)} style={{ width: "130px", padding: "8px", borderRadius: "8px", border: "1px solid #d7d7d7" }}>
                        {["Rice", "Fruit", "Pulses", "Oils", "Dairy", "Vegetables", "general"].map((category) => <option key={category} value={category}>{category}</option>)}
                      </select>
                    </td>
                    <td style={{ padding: "8px" }}><input aria-label={`Product quantity row ${index + 1}`} type="number" min="0" step="1" value={row.stock} onChange={(event) => updateBulkRow(index, "stock", event.target.value)} placeholder="0" style={{ width: "90px", padding: "8px", borderRadius: "8px", border: "1px solid #d7d7d7" }} /></td>
                    <td style={{ padding: "8px" }}><input aria-label={`Product price row ${index + 1}`} type="number" min="0.01" step="0.01" value={row.price} onChange={(event) => updateBulkRow(index, "price", event.target.value)} placeholder="0.00" style={{ width: "100px", padding: "8px", borderRadius: "8px", border: "1px solid #d7d7d7" }} /></td>
                    <td style={{ padding: "8px" }}><input aria-label={`Product description row ${index + 1}`} value={row.description} onChange={(event) => updateBulkRow(index, "description", event.target.value)} placeholder="Optional description" style={{ width: "220px", padding: "8px", borderRadius: "8px", border: "1px solid #d7d7d7" }} /></td>
                    <td style={{ padding: "8px" }}><button type="button" onClick={() => removeBulkRow(index)} disabled={bulkRows.length === 1} style={{ border: "none", background: "#fee2e2", color: "#991b1b", borderRadius: "8px", padding: "8px 10px", cursor: bulkRows.length === 1 ? "not-allowed" : "pointer" }}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "14px", flexWrap: "wrap" }}>
            <button type="button" onClick={addBulkRow} className="secondary-btn">Add row</button>
            <button type="button" onClick={handleBulkSubmit} disabled={bulkSaving} className="primary-btn">{bulkSaving ? "Saving rows..." : `Save ${bulkRows.length} row${bulkRows.length === 1 ? "" : "s"}`}</button>
          </div>
        </section>
      </main>
    </div>
  );
}
