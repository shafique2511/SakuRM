/**
 * Local Notification and Activity Audit Trigger service
 */

export function initRetentionAuditer() {
  if (typeof window === 'undefined') return;

  // 1. Record opening activity
  updateLastActiveTimestamp();

  // 2. Start scheduler loop (checks every 30 seconds)
  const intervalId = setInterval(() => {
    checkRetentionNotification();
  }, 30000);

  // Initial immediate check
  checkRetentionNotification();

  // Return cleanup
  return () => clearInterval(intervalId);
}

export function updateLastActiveTimestamp() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('saku_last_active_time', Date.now().toString());
  } catch (err) {
    console.warn('LocalStorage not accessible', err);
  }
}

async function checkRetentionNotification() {
  if (typeof window === 'undefined') return;
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const now = new Date();
  const hours = now.getHours();
  const minutes = now.getMinutes();

  // Target trigger time: at or after 21:30 (9:30 PM) local time
  if (hours > 21 || (hours === 21 && minutes >= 30)) {
    const todayStr = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    
    // Check if we already notified today to prevent double alerts
    const lastNotified = localStorage.getItem('saku_last_notified_date');
    if (lastNotified === todayStr) {
      return;
    }

    // Check if user was active today
    const lastActiveRaw = localStorage.getItem('saku_last_active_time');
    let wasActiveToday = false;

    if (lastActiveRaw) {
      const lastActiveDate = new Date(parseInt(lastActiveRaw, 10));
      if (
        lastActiveDate.getFullYear() === now.getFullYear() &&
        lastActiveDate.getMonth() === now.getMonth() &&
        lastActiveDate.getDate() === now.getDate()
      ) {
        wasActiveToday = true;
      }
    }

    if (!wasActiveToday) {
      // Trigger silent browser notification prompting retention
      try {
        localStorage.setItem('saku_last_notified_date', todayStr);
        new Notification("SakuRM Check-in", {
          body: "Keep up the tracking habit! You haven't checked your balance pool or logged any transactions today. 📑",
          silent: true,
          icon: "https://img.icons8.com/color/512/000000/google-wallet.png"
        });
      } catch (e) {
        console.error("Failed to trigger retention notification", e);
      }
    }
  }
}
