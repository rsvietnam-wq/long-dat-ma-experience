window.LDM_BBQ_MENU = {
  pendingLabel: "Chờ xác nhận",
  title: "BBQ & SEAFOOD NIGHT",
  description: "Một đêm tiệc nướng giữa không gian Hồ Tràm. Hải sản tươi, bếp than hồng, ánh đèn vàng và những cuộc vui bên bạn bè.",
  categories: [
    { id: "hai-san-nuong", name: "Hải sản nướng", image: "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/tom-nuong.jpg" },
    { id: "thit-nuong", name: "Thịt nướng", image: "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/muc-nuong.jpg" },
    { id: "mon-an-kem", name: "Món ăn kèm", image: "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/com-chien-hai-san.jpg" },
    { id: "rau-salad", name: "Rau và salad", image: "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/goi-rau-vuon.jpg" },
    { id: "nuoc-uong", name: "Nước uống", image: "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/nuoc-dua-tuoi.jpg" },
    { id: "combo-bbq-party", name: "Combo BBQ Party", image: "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/combo-com-nha-4-nguoi.jpg" },
    { id: "setup-tiec", name: "Dịch vụ setup tiệc", image: "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/ca-nuong.jpg" }
  ],
  localCategories: null,
  items: [],
  orderForDisplay(items) {
    return [...items];
  }
};

window.LDM_BBQ_MENU.localCategories = window.LDM_BBQ_MENU.categories.slice();
