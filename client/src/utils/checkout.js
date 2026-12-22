export const formatMoney = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

export const emptyAddress = {
  name: "",
  phone: "",
  pincode: "",
  house: "",
  street: "",
  landmark: "",
  city: "",
  state: "",
  type: "Home",
  location: null,
};

export const formatAddress = (address = {}) =>
  [
    address.house,
    address.street,
    address.landmark,
    address.city,
    address.state,
    address.pincode,
  ].filter(Boolean).join(", ");

export const isValidUpiId = (value) =>
  /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(String(value || "").trim());

export const getCartItemId = (item) => String(item._id || item.productId || item.name);

export const getCartCount = (items) =>
  items.reduce((total, item) => total + Math.max(1, Number(item.quantity) || 1), 0);

export const toCheckoutItems = (items) =>
  items.map((item) => ({
    productId: item.productId || item._id,
    quantity: Math.max(1, Number(item.quantity) || 1),
  }));

export const getApiMessage = async (response, fallback) => {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || fallback);
  return data;
};
