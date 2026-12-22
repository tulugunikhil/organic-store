import { createContext, useCallback, useMemo, useState } from "react";

export const CartContext = createContext();

const itemId = (item) => String(item._id || item.productId || item.name);

export const CartProvider = ({ children }) => {
  const [cart, setCart] = useState([]);

  const addToCart = useCallback((product) => {
    setCart((previous) => {
      const id = itemId(product);
      const existing = previous.find((item) => itemId(item) === id);
      if (!existing) return [...previous, { ...product, quantity: 1 }];
      return previous.map((item) => itemId(item) === id
        ? { ...item, quantity: (Number(item.quantity) || 1) + 1 }
        : item);
    });
  }, []);

  const removeFromCart = useCallback((id) => {
    setCart((previous) => previous.filter((item) => itemId(item) !== String(id)));
  }, []);

  const updateQuantity = useCallback((id, quantity) => {
    setCart((previous) => previous
      .map((item) => itemId(item) === String(id) ? { ...item, quantity } : item)
      .filter((item) => item.quantity > 0));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);
  const value = useMemo(
    () => ({ cart, addToCart, removeFromCart, updateQuantity, clearCart }),
    [cart, addToCart, removeFromCart, updateQuantity, clearCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};
