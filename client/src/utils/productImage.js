const realFruitImages = {
  "Fresh Bananas": "/images/products/bananas.jpg",
  "Citrus Oranges": "/images/products/oranges.jpg",
  "Red Apples": "/images/products/red-apples.jpg",
  "Alphonso Mangoes": "/images/products/mangoes.jpg",
  "Fresh Papaya": "/images/products/papaya.jpg",
  "Fresh Pineapple": "/images/products/pineapple.jpg",
  "Seedless Grapes": "/images/products/grapes.jpg",
  Strawberries: "/images/products/strawberries.jpg",
  "Green Kiwi": "/images/products/kiwi.jpg",
  Pomegranate: "/images/products/pomegranate.jpg",
  "Pink Guava": "/images/products/guava.jpg",
  "Sweet Lime": "/images/products/sweet-lime.jpg",
  "Tender Coconut": "/images/products/coconut.jpg",
  Watermelon: "/images/products/watermelon.jpg",
};

const realPulseImages = {
  "Organic Red Lentils": "/images/products/red-lentils.jpg",
  "Brown Lentils": "/images/products/brown-lentils.jpg",
  "Green Lentils": "/images/products/green-lentils.jpg",
  "Kabuli Chana": "/images/products/kabuli-chana.jpg",
  "Desi Chana": "/images/products/desi-chana.jpg",
  "Chana Dal": "/images/products/chana-dal.jpg",
  "Kidney Beans": "/images/products/kidney-beans.jpg",
  "Black Beans": "/images/products/black-beans.jpg",
  "Pinto Beans": "/images/products/pinto-beans.jpg",
  "Black-Eyed Peas": "/images/products/black-eyed-peas.jpg",
  "Toor Dal": "/images/products/toor-dal.jpg",
  "Moong Dal": "/images/products/moong-dal.jpg",
  "Urad Dal": "/images/products/urad-dal.jpg",
};

const realRiceImages = {
  "Royal Basmati Rice": "/images/products/royal-basmati-rice.jpg",
  "Sona Masoori Rice": "/images/products/sona-masoori-rice.jpg",
  "Brown Rice": "/images/products/brown-rice.jpg",
  Quinoa: "/images/products/quinoa.jpg",
  "HMT Rice": "/images/products/hmt-rice.jpg",
  "Samba Masuri Rice": "/images/products/samba-masuri-rice.jpg",
  "Samba Masoori Rice": "/images/products/samba-masuri-rice.jpg",
  "Swarna Rice": "/images/products/swarna-rice.jpg",
  "Organic Jasmine Rice": "/images/products/organic-jasmine-rice.jpg",
};

const realOilImages = {
  "Cold Pressed Groundnut Oil": "/images/products/groundnut-oil.jpg",
  "Virgin Coconut Oil": "/images/products/coconut-oil.jpg",
  "Sesame Oil": "/images/products/sesame-oil.jpg",
  "Extra Virgin Olive Oil": "/images/products/olive-oil.jpg",
  "Sunflower Oil": "/images/products/sunflower-oil.jpg",
};

const realDairyImages = {
  "Farm Fresh Milk": "/images/products/milk.jpg",
  "Organic Paneer": "/images/products/paneer.jpg",
  "A2 Cow Ghee": "/images/products/ghee.jpg",
  "Fresh Curd": "/images/products/curd.jpg",
};

const realVegetableImages = {
  "Farm Spinach": "/images/products/spinach.jpg",
  "Organic Carrots": "/images/products/carrots.jpg",
  "Baby Potatoes": "/images/products/baby-potatoes.jpg",
  "Bell Peppers": "/images/products/bell-peppers.jpg",
  Cauliflower: "/images/products/cauliflower.jpg",
};

export function getProductImage(product) {
  const name = String(product?.name || "Organic Product");
  const category = String(product?.category || "");
  if (category.toLowerCase() === "fruit" && realFruitImages[name]) return realFruitImages[name];
  if (category.toLowerCase() === "pulses" && realPulseImages[name]) return realPulseImages[name];
  if (category.toLowerCase() === "rice" && realRiceImages[name]) return realRiceImages[name];
  if (category.toLowerCase() === "oils" && realOilImages[name]) return realOilImages[name];
  if (category.toLowerCase() === "dairy" && realDairyImages[name]) return realDairyImages[name];
  if (category.toLowerCase() === "vegetables" && realVegetableImages[name]) return realVegetableImages[name];

  const fallbackSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
      <rect width="800" height="600" rx="36" fill="#edf5ed"/>
      <circle cx="400" cy="260" r="130" fill="#fff"/>
      <text x="400" y="290" text-anchor="middle" font-size="100">🌿</text>
      <rect x="70" y="450" width="660" height="96" rx="48" fill="#fff"/>
      <text x="400" y="512" text-anchor="middle" font-family="Arial,sans-serif" font-size="38" font-weight="700" fill="#173626">${name}</text>
    </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(fallbackSvg)}`;
}
