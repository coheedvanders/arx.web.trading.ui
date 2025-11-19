(function (global) {
  global.AIRO = global.AIRO || {};
  global.AIRO.Notification = {
    showPagePreLoader: function (title, message){
      window.AIRO.notificationStore.showPreLoader(title,message);
    },

    hidePagePreLoader: function(){
      window.AIRO.notificationStore.hidePreLoader();
    },

    showAlert: function (type,title,message) {
      window.AIRO.notificationStore.showAlert(type,title,message);
    },

    showNotification: function (type, position, title, message){
      window.AIRO.notificationStore.showNotification(type,position,title,message);
    },
    showDialog: function (type, title, message, buttonConfiguration){
      window.AIRO.notificationStore.showDialog(type,title, message, buttonConfiguration);
    }
  };
})(typeof window !== "undefined" ? window : globalThis);