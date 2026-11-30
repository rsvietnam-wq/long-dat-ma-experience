// Verify the upgraded menu manager interface on localhost
goto_url("http://127.0.0.1:8765/menu-manager.html");
wait_for_load();

print("URL:", js("location.href"));
print("Title:", js("document.title"));
print("Save button:", js("document.querySelector('#save') ? 'YES' : 'NO'"));
print("Cancel button:", js("document.querySelector('#cancel') ? 'YES' : 'NO'"));
print("Save hint label:", js("document.querySelector('#save-hint-label').textContent"));
print("Save hint detail:", js("document.querySelector('#save-hint-detail').textContent"));
print("Dirty state:", js("document.querySelector('#dirty-state').textContent"));
print("Stats:", js("JSON.stringify(Array.from(document.querySelectorAll('#stat-total, #stat-available, #stat-sold-out, #stat-hidden, #stat-missing')).map(function(x){return x.textContent}).join('|')))"));
print("Rows:", js("document.querySelectorAll('#menu-rows tr[data-id]').length"));
print("Images:", js("document.querySelectorAll('#menu-rows img').length"));
print("Save disabled:", js("document.querySelector('#save').disabled"));
print("Cancel disabled:", js("document.querySelector('#cancel').disabled"));
print("Status:", js("document.querySelector('#status-line').textContent"));
print("Banner:", js("(()=>{var b=document.querySelector('#status-banner');return {hidden:b.classList.contains('hidden-state'),icon:b?b.querySelector('#status-banner-icon').textContent:'',label:b?b.querySelector('#status-banner-label').textContent:'',buttons:b?b.querySelectorAll('#status-banner-buttons button').length:0}})())"));
print(capture_screenshot());
