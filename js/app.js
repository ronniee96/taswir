/* Taswir boot: routes, demo library, first paint. */
"use strict";

Router.on("/",Pages.landing);
Router.on("/connect",Pages.connect);
Router.on("/scan",Pages.scan);
Router.on("/swipe",Pages.swipe);
Router.on("/albums",Pages.albums);
Router.on("/duplicates",Pages.duplicates);
Router.on("/blur",Pages.blur);
Router.on("/people",Pages.people);
Router.on("/timeline",Pages.timeline);
Router.on("/share",Pages.share);
Router.on("/s",Pages.sharedView);
Router.on("/trash",Pages.trash);
Router.on("/memories",Pages.memories);
Router.on("/settings",Pages.settings);

(function boot(){
  Store.load();
  if(!Store.state.items.length){
    Store.state.items=DemoLibrary.build();
    Store.save();
    setTimeout(()=>Ui.toast("Demo library loaded — 76 items. Connect to import yours 👀"),600);
  }
  Store.state.items.forEach(i=>{if(!i.status)i.status="undecided";if(!Array.isArray(i.tags))i.tags=[];}); // normalize older saves
  bindToggles();
  buildNav();
  Ui.updateXp();Ui.updateStreak();Ui.updateReclaimed();
  Router.render();
})();
