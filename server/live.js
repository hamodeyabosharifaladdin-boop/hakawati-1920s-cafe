'use strict';

const fs = require('fs');
const path = require('path');

let WebcastPushConnection = null;
try {
  ({ WebcastPushConnection } = require('tiktok-live-connector'));
} catch (_) {
  WebcastPushConnection = null;
}

class TikTokLiveBridge {
  constructor({ engine, io, dataDir }) {
    this.engine = engine;
    this.io = io;
    this.dataDir = dataDir || path.join(process.cwd(), 'data');
    this.username = String(process.env.TIKTOK_USERNAME || '').trim().replace(/^@/, '');
    this.connection = null;
    this.status = 'offline';
    this.retryMs = 15000;
    this.maxRetryMs = 45000;
    this.retryTimer = null;
    this.seenGifts = {};
    this.loadSeenGifts();
  }

  loadSeenGifts() {
    try {
      const file = path.join(this.dataDir, 'gifts-seen.json');
      if (fs.existsSync(file)) {
        this.seenGifts = JSON.parse(fs.readFileSync(file, 'utf8'));
      }
    } catch (_) {
      this.seenGifts = {};
    }
  }

  saveSeenGift(giftName, iconUrl) {
    if (!giftName || !iconUrl) return;
    this.seenGifts[giftName] = iconUrl;
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      fs.writeFileSync(
        path.join(this.dataDir, 'gifts-seen.json'),
        JSON.stringify(this.seenGifts, null, 2)
      );
    } catch (_) {}
  }

  getStatus() {
    return {
      username: this.username,
      status: this.status,
      connectorAvailable: Boolean(WebcastPushConnection),
      seenGiftsCount: Object.keys(this.seenGifts).length
    };
  }

  setUsername(newUsername) {
    this.username = String(newUsername || '').trim().replace(/^@/, '');
    this.disconnect();
    if (this.username) {
      this.connect();
    }
    return this.getStatus();
  }

  disconnect() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.connection) {
      try {
        this.connection.disconnect();
      } catch (_) {}
      this.connection = null;
    }
    this.status = 'offline';
    this.io.emit('live:status', this.getStatus());
  }

  roomStatus(info) {
    return info?.data?.status ?? info?.status ?? info?.roomInfo?.status ?? null;
  }

  async connect() {
    if (!this.username || !WebcastPushConnection) {
      this.status = 'offline';
      this.io.emit('live:status', this.getStatus());
      return;
    }

    this.disconnect();
    this.status = 'connecting';
    this.io.emit('live:status', this.getStatus());

    const options = {
      enableExtendedGiftInfo: true,
      processInitialData: false
    };
    if (process.env.EULER_API_KEY) {
      options.signApiKey = process.env.EULER_API_KEY;
    }

    const conn = new WebcastPushConnection(this.username, options);
    this.connection = conn;

    try {
      let roomInfo = null;
      try {
        roomInfo = await conn.getRoomInfo();
      } catch (_) {
        roomInfo = null;
      }

      const st = this.roomStatus(roomInfo);
      if (st !== null && st !== 2) {
        let liveFallback = false;
        try {
          if (typeof conn.fetchIsLive === 'function') {
            liveFallback = await conn.fetchIsLive();
          }
        } catch (_) {
          liveFallback = false;
        }
        if (!liveFallback) {
          this.status = 'offline';
          this.io.emit('live:status', this.getStatus());
          this.scheduleRetry();
          return;
        }
      }

      await conn.connect();
      this.status = 'live';
      this.retryMs = 15000;
      this.io.emit('live:status', this.getStatus());

      // محاولة جلب الهدايا المتاحة مع تجاوز خطأ 403 بأمان
      try {
        const available = await conn.getAvailableGifts();
        if (Array.isArray(available)) {
          available.forEach((g) => {
            const url = g?.image?.url_list?.[0];
            if (g?.name && url) this.saveSeenGift(g.name, url);
          });
        }
      } catch (_) {}

      conn.on('gift', (data) => {
        if (data?.giftType === 1 && !data?.repeatEnd) return;
        const giftName = data?.giftName || `Gift #${data?.giftId || '0'}`;
        const giftPictureUrl = data?.giftPictureUrl || this.seenGifts[giftName] || '';
        if (giftPictureUrl) this.saveSeenGift(giftName, giftPictureUrl);

        const result = this.engine.handleGift({
          giftName,
          username: data?.uniqueId || data?.nickname || 'متابع',
          repeatCount: data?.repeatCount || 1,
          profilePictureUrl: data?.profilePictureUrl || '',
          giftPictureUrl
        });
        this.io.emit('gift:received', result);
        this.io.emit('state:update', this.engine.getSnapshot());
      });

      conn.on('chat', (data) => {
        const res = this.engine.handleChatMessage({
          username: data?.uniqueId || data?.nickname || 'متابع',
          comment: data?.comment || '',
          wing: 'men'
        });
        if (res.allowed) {
          this.io.emit('chat:message', {
            sender: data?.uniqueId || data?.nickname || 'متابع',
            text: res.cleanText,
            withdrawn: res.withdrawn,
            wing: res.wing
          });
          this.io.emit('state:update', this.engine.getSnapshot());
        }
      });

      conn.on('like', (data) => {
        this.engine.state.stats.likes += Number(data?.likeCount || 1);
        this.io.emit('state:update', this.engine.getSnapshot());
      });

      conn.on('disconnected', () => {
        this.status = 'offline';
        this.io.emit('live:status', this.getStatus());
        this.scheduleRetry();
      });
    } catch (_) {
      this.status = 'offline';
      this.io.emit('live:status', this.getStatus());
      this.scheduleRetry();
    }
  }

  scheduleRetry() {
    if (this.retryTimer || !this.username) return;
    const wait = this.retryMs;
    this.retryMs = Math.min(this.maxRetryMs, Math.round(this.retryMs * 1.5));
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, wait);
  }
}

module.exports = { TikTokLiveBridge };
