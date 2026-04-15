# THE GRIM TEAM — VK Bot (VPS)

VK-бот с AI на базе Claude. Отвечает на вопросы об играх, правилах, мастерах, командах.

## Шаг 1 — VK

1. Управление сообществом → **Настройки → API → Ключи → Создать ключ** (права: Сообщения)
   → сохранить как `VK_TOKEN`
2. **API → Callback API → Добавить сервер**
   - URL: `https://ВАШ_ДОМЕН/webhook`
   - Придумать секрет → `VK_SECRET`
   - Скопировать строку подтверждения → `VK_CONFIRM`
3. В типах событий включить: **Входящие сообщения**
4. **Настройки → Сообщения → Включить**

## Шаг 2 — Firebase Service Account

Firebase Console → Настройки проекта → Сервисные аккаунты → Создать закрытый ключ
Загрузить JSON на сервер: `~/vk-bot/firebase-key.json`

## Шаг 3 — Claude API

console.anthropic.com → API Keys → Create Key → `CLAUDE_API_KEY`

## Шаг 4 — Установка на VPS (Ubuntu/Debian)

```bash
# Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Файлы бота
mkdir -p ~/vk-bot
# Скопируйте index.js и package.json в ~/vk-bot/
cd ~/vk-bot && npm install
```

### .env файл

```bash
nano ~/vk-bot/.env
```

```env
VK_TOKEN=vk1.a.XXXXXXXX
VK_SECRET=ваш_секрет
VK_CONFIRM=строка_из_vk
CLAUDE_API_KEY=sk-ant-XXXXXXXX
FIREBASE_KEY_PATH=/root/vk-bot/firebase-key.json
PORT=3000
```

### Nginx + HTTPS

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo nano /etc/nginx/sites-available/vkbot
```

```nginx
server {
    server_name yourdomain.com;
    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/vkbot /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d yourdomain.com
```

## Шаг 5 — Автозапуск (systemd)

```bash
sudo nano /etc/systemd/system/vkbot.service
```

```ini
[Unit]
Description=THE GRIM TEAM VK Bot
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/root/vk-bot
EnvironmentFile=/root/vk-bot/.env
ExecStart=/usr/bin/node /root/vk-bot/index.js
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable vkbot
sudo systemctl start vkbot
sudo systemctl status vkbot

# Логи
sudo journalctl -u vkbot -f
```

## Проверка

```bash
curl http://localhost:3000/
# → THE GRIM TEAM Bot is running 🎯
```

## Обновление

```bash
cd ~/vk-bot
# Замените index.js, затем:
sudo systemctl restart vkbot
```
