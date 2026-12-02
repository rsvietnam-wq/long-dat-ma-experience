const services = [
 {id:"food",cat:"food",icon:"🍲",tag:"ẨM THỰC",name:"Bữa cơm nhà & món vườn",desc:"Thưởng thức rau trái theo mùa và món ăn địa phương tại không gian Long Đạt Ma.",price:"Thực đơn"},
 {id:"bbq",cat:"food",icon:"🔥",tag:"ẨM THỰC",name:"BBQ & hải sản",desc:"Một đêm tiệc nướng giữa không gian Hồ Tràm. Hải sản tươi, bếp than hồng, ánh đèn vàng và những cuộc vui bên bạn bè.",price:"Thực đơn BBQ"},
 {id:"motorbike",cat:"transport",icon:"🛵",tag:"DI CHUYỂN",name:"Thuê xe máy",desc:"Chủ động khám phá Hồ Tràm và các điểm đến lân cận.",price:"Chờ cập nhật"},
 {id:"bicycle",cat:"transport",icon:"🚲",tag:"DI CHUYỂN",name:"Thuê xe đạp",desc:"Đạp xe qua đường làng, cánh đồng và cung đường ven biển.",price:"Chờ cập nhật"},
 {id:"camping",cat:"nature",icon:"⛺",tag:"THIÊN NHIÊN",name:"Camping sân vườn",desc:"Cắm trại giữa khu vườn xanh, tận hưởng buổi tối ngoài trời.",price:"Chờ cập nhật"},
 {id:"fishing",cat:"nature",icon:"🎣",tag:"THIÊN NHIÊN",name:"Câu cá & trải nghiệm vườn",desc:"Tham quan vườn, thu hoạch rau trái và trải nghiệm câu cá.",price:"Chờ cập nhật"},
 {id:"sup",cat:"beach",icon:"🏄",tag:"BIỂN & THỂ THAO",name:"SUP & hoạt động biển",desc:"Trải nghiệm mặt nước và khám phá bờ biển cùng đơn vị địa phương.",price:"Chờ cập nhật"},
 {id:"surf",cat:"beach",icon:"🌊",tag:"BIỂN & THỂ THAO",name:"Surfing & skimboard",desc:"Kết nối lớp trải nghiệm hoặc thuê dụng cụ theo điều kiện biển.",price:"Chờ cập nhật"},
 {id:"skate",cat:"sport",icon:"🛼",tag:"THỂ THAO",name:"Skate & roller experience",desc:"Làm quen patin, longboard và các hoạt động trên bánh xe.",price:"Chờ cập nhật"},
 {id:"tailor",cat:"craft",icon:"🧵",tag:"THỦ CÔNG",name:"May đo & chỉnh sửa",desc:"Kết nối thợ may địa phương, sửa đồ và đặt sản phẩm theo yêu cầu.",price:"Chờ cập nhật"},
 {id:"craft",cat:"craft",icon:"📿",tag:"THỦ CÔNG",name:"Workshop thủ công",desc:"Tự tay làm vòng hạt, đồ lưu niệm và sản phẩm handmade.",price:"Chờ cập nhật"},
 {id:"wellness",cat:"wellness",icon:"🧘",tag:"THƯ GIÃN",name:"Yoga & thiền",desc:"Khoảng thời gian thư giãn, vận động nhẹ và cân bằng tinh thần.",price:"Chờ cập nhật"}
];
const categories=[["all","Tất cả"],["food","Ẩm thực"],["transport","Di chuyển"],["nature","Thiên nhiên"],["beach","Biển"],["sport","Thể thao"],["craft","Thủ công"],["wellness","Thư giãn"]];
let active="all",localMenuCount=0,bbqMenuCount=0;
const grid=document.querySelector("#serviceGrid"), filters=document.querySelector("#filters"), search=document.querySelector("#search");
function renderFilters(){filters.innerHTML=categories.map(([id,label])=>`<button class="filter ${active===id?"active":""}" data-cat="${esc(id)}">${esc(label)}</button>`).join("");}
function render(){const q=search.value.trim().toLowerCase();const shown=services.filter(s=>(active==="all"||s.cat===active)&&`${s.name} ${s.desc} ${s.tag}`.toLowerCase().includes(q));grid.innerHTML=shown.map(s=>`<article class="service"><div class="service-top"><span class="service-icon">${esc(s.icon)}</span><span class="service-tag">${esc(s.tag)}</span></div><h3>${esc(s.name)}</h3><p>${esc(s.desc)}</p><div class="service-bottom"><span class="price">${esc(s.id==="food"?`Thực đơn · ${localMenuCount} món`:s.id==="bbq"?`BBQ · ${bbqMenuCount} món`:s.price||"Chờ cập nhật")}</span><button class="book-link" data-book="${esc(s.id)}">${s.id==="food"?"XEM THỰC ĐƠN":s.id==="bbq"?"XEM MENU BBQ":"ĐẶT NGAY ↗"}</button></div></article>`).join("");document.querySelector("#empty").classList.toggle("hidden",shown.length>0);}
filters.addEventListener("click",e=>{const b=e.target.closest("[data-cat]");if(!b)return;active=b.dataset.cat;renderFilters();render();});
search.addEventListener("input",render);renderFilters();render();
async function copyText(value){try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(value);return true;}}catch(_){}return false;}
const modal=document.querySelector("#bookingModal");
function openBooking(id){const s=services.find(x=>x.id===id);if(!s)return;document.querySelector("#serviceId").value=id;document.querySelector("#modalTitle").textContent=s.name;document.querySelector("#modalDesc").textContent=s.desc+" · "+s.price;modal.classList.remove("hidden");document.body.style.overflow="hidden";}
function closeBooking(){modal.classList.add("hidden");document.body.style.overflow="";}
grid.addEventListener("click",e=>{const b=e.target.closest("[data-book]");if(!b)return;if(b.dataset.book==="food"||b.dataset.book==="bbq"){openFoodOrder(b.dataset.book);return;}openBooking(b.dataset.book);});
document.querySelector("#closeModal").addEventListener("click",closeBooking);
modal.addEventListener("click",e=>{if(e.target===modal)closeBooking();});
document.querySelector("#bookingForm").addEventListener("submit",e=>{e.preventDefault();const s=services.find(x=>x.id===document.querySelector("#serviceId").value);if(!s)return;const date=document.querySelector("#date").value,name=document.querySelector("#guestName").value.trim(),stay=document.querySelector("#guestStay").value.trim(),partySize=Number(document.querySelector("#people").value),note=document.querySelector("#note").value.trim();const msg=[`Xin chào ${window.LDM_CONFIG.businessName}, tôi muốn hỏi đặt dịch vụ: ${s.name}`,`Họ tên: ${name}`,`Phòng / nơi lưu trú: ${stay}`,`Ngày: ${date}`,`Giờ: ${document.querySelector("#time").value||"Linh hoạt"}`,`Số người: ${partySize}`,`Ghi chú: ${note||"Không có"}`].join("\n");const phone=window.LDM_CONFIG.whatsappNumber,status=document.querySelector("#bookingStatus");if(phone){const opened=window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,"_blank");if(opened)opened.opener=null;status.textContent="Đã mở WhatsApp. Anh/chị kiểm tra nội dung và nhấn Gửi để gửi yêu cầu.";}else{copyText(msg);status.textContent="Chưa cấu hình số WhatsApp. Nội dung yêu cầu đã được chuẩn bị để sao chép.";}});

let foodData=window.LDM_FOOD_MENU, foodCategories=foodData.localCategories||foodData.categories;
const bbqData=window.LDM_BBQ_MENU, order=window.LDM_FOOD_ORDER, foodDialog=document.querySelector("#foodOrderModal"), foodContent=document.querySelector("#foodOrderContent");
const cartStorage=(()=>{try{return window.localStorage;}catch(_){return {getItem:()=>null,setItem:()=>{throw new Error("storage unavailable");}};}})();
let activeMenu="food",cart=[], menuCategory="all", orderStage="menu", selectedFoodId=null, detailQuantity=1, guestDetails={name:"",stay:"",time:"",date:"",people:"2",location:"",note:""}, lastFocus=null, orderSending=false;
const menuReady=window.LDM_LOCAL_MENU.load(foodData,"food").then(data=>{localMenuCount=foodData.items.length;render();window.LDM_LOCAL_MENU.connect("food");return data;}).catch(error=>{console.error("Could not load local menu.csv.",error.message);localMenuCount=0;render();return null;});
const bbqMenuReady=window.LDM_LOCAL_MENU.load(bbqData,"bbq").then(data=>{bbqMenuCount=bbqData.items.length;render();window.LDM_LOCAL_MENU.connect("bbq");return data;}).catch(error=>{console.error("Could not load BBQ menu CSV.",error.message);bbqMenuCount=0;render();return null;});
function persistCart(){order.writeCart(cartStorage,cart,activeMenu==="bbq"?"ldm-bbq-cart":"ldm-food-cart");}
function esc(value){return String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[char]));}
function getItem(id){return foodData.items.find(item=>item.id===id);}
function selectMenu(menuId){
  activeMenu=menuId;
  foodData=menuId==="bbq"?bbqData:window.LDM_FOOD_MENU;
  foodCategories=foodData.localCategories||foodData.categories;
  cart=order.readCart(cartStorage,foodData.items,menuId==="bbq"?"ldm-bbq-cart":"ldm-food-cart");
  guestDetails={name:"",stay:"",time:"",date:"",people:"2",location:"",note:"",partyRequest:menuId==="bbq"};
  document.querySelector("#foodModalTitle").textContent=menuId==="bbq"?bbqData.title:"Bữa cơm nhà & món vườn";
  foodDialog.querySelector(".food-modal-brand .eyebrow").textContent=menuId==="bbq"?"LONG ĐẠT MA · HỒ TRÀM":"LONG ĐẠT MA · FOOD ORDER";
  foodDialog.classList.toggle("bbq-theme",menuId==="bbq");
}

function displayName(item){return item.name;}
function displayPrice(item){return Number.isSafeInteger(item?.price)&&item.price>0&&typeof item.unit==="string"&&item.unit.trim()?`${order.formatMoney(item.price)} / ${esc(item.unit)}`:foodData.pendingLabel;}
function displayAvailability(available){return available===true?"Còn món":available===false?"Hết món":foodData.pendingLabel;}
function foodImageMarkup(item,detail=false){const category=foodCategories.find(entry=>entry.id===item.category),categoryImages={kho:"./assets/menu/kho.svg",canh:"./assets/menu/canh.svg",rau:"./assets/menu/rau.svg","chien-xao":"./assets/menu/chien-xao.svg",combo:"./assets/menu/combo.svg"},source=item.image||category?.image||categoryImages[item.category]||"./assets/menu/combo.svg",alt=`Ảnh ${item.name}`;if(detail)return `<div class="food-detail-image"><img class="food-detail-photo" src="${esc(source)}" alt="${esc(alt)}" loading="lazy"></div>`;return `<img class="food-product-photo" src="${esc(source)}" alt="${esc(alt)}" loading="lazy">`;}
function renderCart(){const lines=cart.map(line=>{const item=getItem(line.id);if(!item)return "";const linePrice=order.lineTotal(line,foodData.items);return `<li class="food-cart-line"><div><strong>${esc(displayName(item))}</strong><small>${displayPrice(item)} × ${line.quantity}${linePrice===null?"":" = "+order.formatMoney(linePrice)}</small><small class="cart-stock">Tình trạng: ${displayAvailability(item.available)}</small><div class="quantity"><button type="button" data-qty="-1" data-id="${item.id}" aria-label="Giảm ${esc(displayName(item))}">−</button><span>${line.quantity}</span><button type="button" data-qty="1" data-id="${item.id}" aria-label="Tăng ${esc(displayName(item))}">+</button><button type="button" class="remove-item" data-remove="${item.id}">Xóa</button></div></div></li>`;}).join("");const total=order.total(cart,foodData.items),hasIncomplete=cart.some(line=>order.lineTotal(line,foodData.items)===null),checkoutAction=activeMenu==="bbq"?"plan-party":"checkout",checkoutLabel=activeMenu==="bbq"?"LET'S PLAN MY PARTY":"NHẬP THÔNG TIN ĐẶT MÓN ↗";return `<aside class="food-cart"><div class="food-cart-heading"><h3>${activeMenu==="bbq"?"Giỏ tiệc BBQ":"Giỏ món ăn"}</h3><span>${cart.reduce((sum,line)=>sum+line.quantity,0)} món</span></div>${cart.length?`<ul>${lines}</ul><button class="text-button" type="button" data-action="clear-cart">Xóa toàn bộ</button>`:`<p class="cart-empty">Giỏ hàng đang trống.</p>`}<div class="food-total"><span>Tổng tiền</span><strong>${total===null?foodData.pendingLabel:order.formatMoney(total)}</strong></div>${hasIncomplete?`<p class="pending-notice">Một số món chưa có giá hoặc đơn vị bán; vui lòng liên hệ để biết thêm.</p>`:""}<button type="button" class="gold-btn food-checkout" data-action="${checkoutAction}" ${cart.length?"":"disabled"}>${checkoutLabel}</button></aside>`;}
function renderBBQLanding(){
  const steps=[
    ["STEP 01","CHOOSE YOUR FOOD",["Fresh Seafood","Meat Grill","Garden Vegetables","Side Dishes","Fruits & Desserts","Drinks"]],
    ["STEP 02","CHOOSE YOUR SPACE",["Garden Party","Fish Pond","Private Corner"]],
    ["STEP 03","CHOOSE YOUR EXPERIENCE",["Cook Together — Tự tay nướng","Host Assisted — Chủ nhà hỗ trợ","Full Party Service — Chuẩn bị và phục vụ trọn gói"]],
    ["STEP 04","MAKE IT SPECIAL",["Birthday","Anniversary","Friends Gathering","Music & Speaker","Outdoor Movie","Custom Decoration"]]
  ];
  const stepCards=steps.map(([number,title,options])=>`<article class="bbq-step"><p class="bbq-step-number">${number}</p><h3>${title}</h3><ul>${options.map(option=>`<li>${esc(option)}</li>`).join("")}</ul></article>`).join("");
  return `<section class="bbq-hero" aria-labelledby="bbq-hero-title">
    <div class="bbq-hero-copy">
      <p class="eyebrow">LONG ĐẠT MA · HỒ TRÀM</p>
      <h1 id="bbq-hero-title">BBQ &amp; SEAFOOD NIGHT</h1>
      <p class="bbq-tagline">Your Night. Your Party. Your Way.</p>
      <p class="bbq-hero-description">Một buổi tối của riêng bạn giữa khu vườn Hồ Tràm.</p>
      <div class="bbq-hero-actions">
        <button type="button" class="bbq-primary-button" data-scroll-to="bbq-design">DESIGN YOUR PARTY</button>
        <button type="button" class="bbq-secondary-button" data-scroll-to="bbq-menu">EXPLORE THE MENU</button>
      </div>
    </div>
    <img class="bbq-hero-image" src="./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/ca-nuong.jpg" alt="Cá nướng cho bữa tiệc BBQ">
  </section>
  <section class="bbq-welcome" aria-labelledby="bbq-welcome-title">
    <p class="eyebrow">HOST WELCOME</p>
    <h2 id="bbq-welcome-title">TỐI NAY, MÌNH CÙNG MỞ TIỆC NHÉ!</h2>
    <div class="bbq-welcome-copy">
      <p>Tôi không muốn bạn phải chọn một thực đơn cố định rồi dùng bữa theo cách có sẵn.</p>
      <p>Hãy tưởng tượng một buổi tối với bếp than hồng, hải sản tươi trên vỉ nướng, ánh đèn vàng giữa khu vườn và những người bạn thân thiết bên cạnh.</p>
      <p>Bạn thích tôm, ghẹ, mực hay cá nướng? Muốn thêm thịt, rau vườn, món ăn kèm hay một chút trái cây tráng miệng?</p>
      <p>Cứ chọn những gì bạn thích. Tôi sẽ cùng bạn chuẩn bị một bữa tiệc theo cách riêng của bạn.</p>
      <p>Bạn có thể tự tay nướng, hoặc để chúng tôi hỗ trợ. Muốn một bữa tối giản dị, một buổi gặp gỡ bạn bè, sinh nhật hay một bữa tiệc riêng tư – khu vườn luôn có chỗ dành cho bạn.</p>
      <p>Không cần cầu kỳ. Không cần vội vã.</p>
      <p>Chỉ cần món ngon, người vui và một buổi tối thật đáng nhớ.</p>
    </div>
  </section>
  <section class="bbq-design" id="bbq-design" aria-labelledby="bbq-design-title">
    <p class="eyebrow">DESIGN YOUR OWN PARTY</p>
    <h2 id="bbq-design-title">DESIGN YOUR OWN PARTY</h2>
    <div class="bbq-step-grid">${stepCards}</div>
  </section>
  <section class="bbq-host-message" aria-label="PERSONAL HOST MESSAGE">
    <p class="eyebrow">PERSONAL HOST MESSAGE</p>
    <p class="bbq-host-quote">“Bạn mang theo những người mình yêu quý. Phần còn lại, cứ để tôi chuẩn bị.”</p>
    <p class="bbq-host-note">Đây là yêu cầu chuẩn bị tiệc. Chủ nhà sẽ liên hệ xác nhận thực đơn, thời gian và chi phí trước khi đặt tiệc được xác nhận.</p>
    <button type="button" class="bbq-primary-button" data-action="plan-party">LET'S PLAN MY PARTY</button>
  </section>`;
}
function renderMenu(){
  const matching=foodData.items.filter(item=>menuCategory==="all"||item.category===menuCategory);
  const shown=foodData.orderForDisplay(matching);
  const cards=shown.map(item=>{
    const category=foodCategories.find(entry=>entry.id===item.category),line=cart.find(entry=>entry.id===item.id);
    return `<article class="food-product"><button type="button" class="food-product-open" data-detail="${item.id}" aria-label="Xem chi tiết ${esc(displayName(item))}">${foodImageMarkup(item)}<span class="food-product-info"><span class="food-category-label">${esc(category?.name||"Ẩm thực")}</span><strong>${esc(displayName(item))}</strong><span class="food-product-summary">${item.description?esc(item.description):foodData.pendingLabel}</span><span class="food-product-price">${displayPrice(item)}</span><span class="stock">${displayAvailability(item.available)}</span></span></button><button class="gold-btn add-food" data-add="${item.id}" ${item.available===false?"disabled":""}>${line?`ĐÃ CHỌN · ${line.quantity} — THÊM`:"THÊM VÀO GIỎ"}</button></article>`;
  }).join("");
  const categoryButtons=foodCategories.map(category=>`<button type="button" class="filter ${menuCategory===category.id?"active":""}" data-menu-cat="${esc(category.id)}">${esc(category.name)}</button>`).join("");
  if(activeMenu==="bbq"){
    const managerLink='<a class="bbq-manager-link" href="./bbq-manager.html">Quản lý menu BBQ ↗</a>';
    foodContent.innerHTML=`${renderBBQLanding()}
      <section class="bbq-menu-section" id="bbq-menu" aria-labelledby="bbq-menu-title">
        <div class="bbq-menu-heading"><div><p class="eyebrow">EXPLORE THE MENU</p><h2 id="bbq-menu-title">BBQ &amp; SEAFOOD NIGHT</h2></div>${managerLink}</div>
        <div class="food-categories"><button type="button" class="filter ${menuCategory==="all"?"active":""}" data-menu-cat="all">Tất cả</button>${categoryButtons}</div>
        <div class="food-layout"><section class="food-products" aria-label="Thực đơn BBQ">${cards}</section>${renderCart()}</div>
      </section>`;
    return;
  }
  foodContent.innerHTML=`<div class="food-alert"><strong>LONG ĐẠT MA · THỰC ĐƠN</strong><span>14 món mới có giá bán; 15 món hiện có vẫn được giữ trong thực đơn.</span></div><div class="food-categories"><button type="button" class="filter ${menuCategory==="all"?"active":""}" data-menu-cat="all">Tất cả</button>${categoryButtons}</div><div class="food-layout"><section class="food-products" aria-label="Thực đơn">${cards}</section>${renderCart()}</div>`;
}
function renderDetails(){const item=getItem(selectedFoodId);if(!item){orderStage="menu";renderMenu();return;}const category=foodCategories.find(entry=>entry.id===item.category),hasIncomplete=!(Number.isSafeInteger(item.price)&&item.price>0&&item.unit&&item.available===true);foodContent.innerHTML=`<button type="button" class="text-button detail-back" data-action="back-menu">← QUAY LẠI THỰC ĐƠN</button><section class="food-detail">${foodImageMarkup(item,true)}<div class="food-detail-info"><span class="food-category-label">${esc(category?.name||"Ẩm thực")}</span>${item.nameConfirmed===false?`<p class="pending-kicker">${foodData.pendingLabel}</p>`:""}<h3>${esc(displayName(item))}</h3><div class="food-detail-facts"><section><h4>Mô tả món ăn</h4><p>${item.description?esc(item.description):foodData.pendingLabel}</p></section><section><h4>Nguyên liệu</h4><p>${item.ingredients?esc(item.ingredients):foodData.pendingLabel}</p></section><section><h4>Cách chế biến</h4><p>${item.preparation?esc(item.preparation):foodData.pendingLabel}</p></section></div><div class="food-detail-purchase"><div><small>Giá bán (VNĐ)</small><strong>${displayPrice(item)}</strong></div><span class="stock">${displayAvailability(item.available)}</span><div class="detail-quantity"><span>Số lượng</span><button type="button" data-detail-qty="-1" aria-label="Giảm số lượng">−</button><output>${detailQuantity}</output><button type="button" data-detail-qty="1" aria-label="Tăng số lượng">+</button></div><button type="button" class="gold-btn" data-add-detail="${item.id}" ${item.available===false?"disabled":""}>THÊM VÀO GIỎ</button>${hasIncomplete?`<p class="pending-notice">Giá bán và tình trạng của món này cần được Long Đạt Ma kiểm tra trước khi nhận đơn.</p>`:""}</div></div></section>${renderCart()}`;}
function collectGuest(){const form=document.querySelector("#foodGuestForm");if(form){guestDetails={name:form.elements.guestName.value.trim(),stay:form.elements.guestStay.value.trim(),time:activeMenu==="bbq"?form.elements.partyTime.value:form.elements.serviceTime.value,date:activeMenu==="bbq"?form.elements.partyDate.value:"",people:activeMenu==="bbq"?form.elements.partyPeople.value:"",location:activeMenu==="bbq"?form.elements.partyLocation.value:"",note:form.elements.foodNote.value.trim(),partyRequest:activeMenu==="bbq"};}}
function renderGuestForm(){const partyFields=activeMenu==="bbq"?`<label>Ngày tổ chức<input name="partyDate" type="date" required value="${esc(guestDetails.date)}"></label><label>Giờ tổ chức<input name="partyTime" type="time" required value="${esc(guestDetails.time)}"></label><label>Số người<input name="partyPeople" type="number" min="1" required value="${esc(guestDetails.people||"2")}"></label><label>Địa điểm setup<input name="partyLocation" required value="${esc(guestDetails.location)}" placeholder="Ví dụ: sân vườn / khu vực lưu trú"></label>`:`<label>Thời gian muốn phục vụ<input name="serviceTime" type="datetime-local" required value="${esc(guestDetails.time)}"></label>`;foodContent.innerHTML=`<div class="food-alert"><strong>${activeMenu==="bbq"?"THÔNG TIN ĐẶT TIỆC BBQ":"THÔNG TIN ĐẶT MÓN"}</strong><span>Kiểm tra giỏ hàng rồi nhập thông tin để tạo yêu cầu.</span></div><h3 class="food-step-title">Thông tin khách hàng</h3><form id="foodGuestForm" class="food-guest-form"><label>Tên khách<input name="guestName" required autocomplete="name" value="${esc(guestDetails.name)}" placeholder="Tên của anh/chị"></label><label>Phòng lưu trú<input name="guestStay" required value="${esc(guestDetails.stay)}" placeholder="Ví dụ: Phòng 2 / homestay"></label>${partyFields}<label>Ghi chú đặc biệt<textarea name="foodNote" rows="3" placeholder="Dị ứng, khẩu vị, yêu cầu setup khác">${esc(guestDetails.note)}</textarea></label><div class="food-step-actions"><button type="button" class="outline-btn" data-action="back-menu">← QUAY LẠI GIỎ HÀNG</button><button type="submit" class="gold-btn">XEM LẠI ĐƠN ↗</button></div></form>`;foodContent.querySelector('[name="guestName"]').focus();}
function renderReview(){const lines=cart.map(line=>{const item=getItem(line.id);if(!item)return "";const linePrice=order.lineTotal(line,foodData.items);return `<tr><td>${esc(displayName(item))}<small class="review-stock">Tình trạng: ${displayAvailability(item.available)}</small></td><td>${line.quantity}</td><td>${displayPrice(item)}</td><td>${linePrice===null?foodData.pendingLabel:order.formatMoney(linePrice)}</td></tr>`;}).join("");const total=order.total(cart,foodData.items),guestRows=activeMenu==="bbq"?`<dt>Ngày tổ chức</dt><dd>${esc(guestDetails.date)}</dd><dt>Giờ tổ chức</dt><dd>${esc(guestDetails.time)}</dd><dt>Số người</dt><dd>${esc(guestDetails.people)}</dd><dt>Địa điểm setup</dt><dd>${esc(guestDetails.location)}</dd>`:`<dt>Thời gian phục vụ</dt><dd>${esc(guestDetails.time.replace("T"," "))}</dd>`;foodContent.innerHTML=`<div class="food-alert"><strong>${activeMenu==="bbq"?"YÊU CẦU ĐẶT TIỆC BBQ":"KIỂM TRA ĐƠN"}</strong><span>Kiểm tra món, số lượng, thông tin khách và ghi chú trước khi mở WhatsApp.</span></div><h3 id="foodReviewTitle" tabindex="-1" class="food-step-title">${activeMenu==="bbq"?"Xác nhận yêu cầu đặt tiệc":"Xác nhận yêu cầu đặt món"}</h3><div class="review-table-wrap"><table class="review-table"><thead><tr><th>Món</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead><tbody>${lines}</tbody><tfoot><tr><th colspan="3">Tổng tiền</th><th>${total===null?foodData.pendingLabel:order.formatMoney(total)}</th></tr></tfoot></table></div><dl class="guest-review"><dt>Tên khách</dt><dd>${esc(guestDetails.name)}</dd><dt>Phòng lưu trú</dt><dd>${esc(guestDetails.stay)}</dd>${guestRows}<dt>Ghi chú đặc biệt</dt><dd>${esc(guestDetails.note||"Không có")}</dd></dl><p class="pending-notice">${activeMenu==="bbq"?"Đây là yêu cầu đặt tiệc, chưa phải xác nhận đặt tiệc. Long Đạt Ma sẽ liên hệ để xác nhận khả năng phục vụ và báo giá.":"Yêu cầu của bạn đang chờ Long Đạt Ma xác nhận. Đơn hàng chỉ được xác nhận sau khi Long Đạt Ma phản hồi."}</p><div class="food-step-actions"><button type="button" class="outline-btn" data-action="edit-details">← SỬA THÔNG TIN</button><button type="button" class="outline-btn" data-action="back-menu">SỬA GIỎ HÀNG</button><button type="button" class="gold-btn" data-action="send-whatsapp">MỞ WHATSAPP ↗</button></div><button type="button" class="text-button copy-order" data-action="copy-order">Sao chép nội dung đơn hàng</button><textarea id="copyFallbackText" class="copy-fallback-text" readonly aria-label="Nội dung đơn hàng để sao chép" hidden></textarea><p id="foodCopyStatus" class="copy-status" role="status" aria-live="polite"></p><p class="fineprint">Mở WhatsApp không đồng nghĩa đơn đã gửi hoặc được xác nhận. Hãy kiểm tra và nhấn gửi trong WhatsApp.</p>`;}
function renderFood(){if(orderStage==="menu")renderMenu();else if(orderStage==="details")renderDetails();else if(orderStage==="guest")renderGuestForm();else{renderReview();foodContent.querySelector("#foodReviewTitle").focus();}}
async function openFoodOrder(menuId="food"){await (menuId==="bbq"?bbqMenuReady:menuReady);selectMenu(menuId);lastFocus=document.activeElement;menuCategory="all";orderStage="menu";renderFood();foodDialog.classList.remove("hidden");document.body.style.overflow="hidden";foodDialog.querySelector(".food-close").focus();}
function closeFoodOrder(){foodDialog.classList.add("hidden");document.body.style.overflow="";if(lastFocus)lastFocus.focus();}
function scrollToBBQSection(id){const section=foodContent.querySelector(`#${id}`);if(section)section.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});}
function openCopyFallback(message,status){const statusNode=document.querySelector("#foodCopyStatus"),fallback=document.querySelector("#copyFallbackText");if(!statusNode||!fallback)return;fallback.value=message;fallback.hidden=false;fallback.select();let copied=false;try{copied=document.execCommand("copy");}catch(_){}if(copied)fallback.hidden=true;else fallback.focus();statusNode.textContent=copied?"Đã sao chép nội dung. Hãy dán vào WhatsApp.":status+" Nội dung đơn đã hiện trong ô bên dưới để bạn tự sao chép.";}
async function copyOrder(){const message=order.buildMessage(guestDetails,cart,foodData.items);const statusNode=document.querySelector("#foodCopyStatus"),fallback=document.querySelector("#copyFallbackText");try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(message);if(statusNode)statusNode.textContent="Đã sao chép nội dung. Hãy dán vào WhatsApp.";if(fallback)fallback.hidden=true;}else openCopyFallback(message,"Không thể sao chép tự động.");}catch(_){openCopyFallback(message,"Không thể sao chép tự động.");}}
foodDialog.querySelector(".food-close").addEventListener("click",closeFoodOrder);
foodDialog.addEventListener("click",e=>{if(e.target===foodDialog)closeFoodOrder();});
foodDialog.addEventListener("submit",e=>{if(e.target.id!=="foodGuestForm")return;e.preventDefault();collectGuest();orderStage="review";renderFood();});
foodDialog.addEventListener("click",e=>{const target=e.target.closest("button");if(!target)return;if(target.dataset.scrollTo){scrollToBBQSection(target.dataset.scrollTo);return;}if(target.dataset.menuCat){menuCategory=target.dataset.menuCat;renderMenu();return;}if(target.dataset.detail){selectedFoodId=target.dataset.detail;detailQuantity=1;orderStage="details";renderDetails();return;}if(target.dataset.detailQty){detailQuantity=Math.max(1,detailQuantity+Number(target.dataset.detailQty));renderDetails();return;}if(target.dataset.addDetail){cart=order.add(cart,target.dataset.addDetail,foodData.items,detailQuantity);persistCart();renderDetails();return;}if(target.dataset.add){cart=order.add(cart,target.dataset.add,foodData.items);persistCart();renderMenu();return;}if(target.dataset.qty){cart=order.changeQuantity(cart,target.dataset.id,Number(target.dataset.qty));persistCart();orderStage==="details"?renderDetails():renderMenu();return;}if(target.dataset.remove){cart=order.remove(cart,target.dataset.remove);persistCart();orderStage==="details"?renderDetails():renderMenu();return;}switch(target.dataset.action){case "clear-cart":cart=[];persistCart();orderStage==="details"?renderDetails():renderMenu();break;case "checkout":if(cart.length){orderStage="guest";renderGuestForm();}break;case "plan-party":if(cart.length){orderStage="guest";renderGuestForm();}else scrollToBBQSection("bbq-menu");break;case "back-menu":collectGuest();orderStage="menu";renderMenu();break;case "edit-details":orderStage="guest";renderGuestForm();break;case "copy-order":copyOrder();break;case "send-whatsapp":{if(orderSending)break;orderSending=true;target.disabled=true;const status=document.querySelector("#foodCopyStatus"),message=order.buildMessage(guestDetails,cart,foodData.items),url=order.whatsappUrl(window.LDM_CONFIG.whatsappNumber||"84903881230",message);if(url.length>7000){copyOrder();}else{const opened=window.open(url,"_blank");if(opened){opened.opener=null;if(status)status.textContent="WhatsApp đã mở. Anh/chị kiểm tra nội dung và nhấn Gửi để hoàn tất yêu cầu.";}else{copyOrder();}}orderSending=false;target.disabled=false;break;}}});
document.addEventListener("keydown",e=>{if(foodDialog.classList.contains("hidden"))return;if(e.key==="Escape"){closeFoodOrder();return;}if(e.key==="Tab"){const nodes=[...foodDialog.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(node=>!node.hidden);if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});document.addEventListener("keydown",e=>{if(e.key==="Escape"&&foodDialog.classList.contains("hidden"))closeBooking();});
if("serviceWorker" in navigator && location.protocol!=="file:"){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));}

const renderCsvMenu=renderMenu;
renderMenu=function(){
  renderCsvMenu();
  const summary=foodContent.querySelector(".food-alert span");
  if(summary&&activeMenu==="food")summary.textContent=`${foodData.items.filter(item=>item.priceConfirmed).length} món có giá; các món chưa được xác nhận vẫn để trống giá.`;
};
window.addEventListener("ldm:local-menu-updated",event=>{
  const menuId=event.detail?.menuId||"food";
  const targetMenu=menuId==="bbq"?bbqData:window.LDM_FOOD_MENU;
  if(menuId==="bbq")bbqMenuCount=targetMenu.items.length;
  else localMenuCount=targetMenu.items.length;
  if(activeMenu===menuId){
    foodData=targetMenu;
    foodCategories=foodData.localCategories||foodData.categories;
    cart=order.readCart(cartStorage,foodData.items,menuId==="bbq"?"ldm-bbq-cart":"ldm-food-cart");
  }
  render();
  if(!foodDialog.classList.contains("hidden")&&activeMenu===menuId)renderFood();
});
