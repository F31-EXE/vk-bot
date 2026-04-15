require('dotenv').config();
const express = require('express');
const axios = require('axios');
const admin = require('firebase-admin');

const serviceAccount = require(process.env.FIREBASE_KEY_PATH || './firebase-key.json');
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

const VK_TOKEN   = process.env.VK_TOKEN;
const VK_SECRET  = process.env.VK_SECRET;
const VK_CONFIRM = process.env.VK_CONFIRM;
const PORT       = process.env.PORT || 3000;
const EKB_TZ     = 'Asia/Yekaterinburg';

const app = express();
app.use(express.json());

async function send(userId, text) {
  await axios.post('https://api.vk.com/method/messages.send', null, {
    params: { user_id: userId, message: text, random_id: Date.now(), access_token: VK_TOKEN, v: '5.131' }
  });
}

function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('ru-RU', {
    weekday: 'short', day: 'numeric', month: 'long',
    hour: '2-digit', minute: '2-digit', timeZone: EKB_TZ
  }) + ' (ЕКБ)';
}

async function getGames() {
  const snap = await db.collection('games').orderBy('startDate').get();
  const now = new Date();
  return snap.docs.map(d => ({...d.data(), id: d.id})).filter(g => new Date(g.startDate || g.date) >= now).slice(0, 5);
}

async function getPast() {
  const snap = await db.collection('games').orderBy('startDate', 'desc').get();
  const now = new Date();
  return snap.docs.map(d => ({...d.data(), id: d.id})).filter(g => new Date(g.startDate || g.date) < now).slice(0, 5);
}

async function getCol(name) {
  const snap = await db.collection(name).get();
  return snap.docs.map(d => d.data());
}

async function getReply(text) {
  const t = text.toLowerCase().trim();

  if (t.match(/^(помощь|помоги|старт|start|меню|команды|help|\?)$/)) {
    return `🎯 THE GRIM TEAM — страйкбольный календарь

Напишите одно из слов:

🗓 игры — ближайшие игры
📋 прошедшие — прошедшие игры
🔧 мастера — мастера по ремонту
🏢 организаторы — организаторы игр
🛡 клубы — страйкбольные клубы
👥 команды — команды Урала
📜 правила — правила страйкбола
📏 лимиты — лимиты скорости хронографа
🎯 поражение — правила поражения
💥 гранаты — правила пиротехники
🔇 аут — правило аута
🗺 зоны — зоны мероприятия
🌐 сайт — ссылка на сайт`;
  }

  if (t.match(/игр|ближайш|расписани|когда|анонс/)) {
    const games = await getGames();
    if (!games.length) return '📅 Предстоящих игр пока нет.\n\n🌐 https://strikeball-calendar.web.app/';
    let msg = `🗓 Ближайшие игры (${games.length}):\n\n`;
    games.forEach(g => {
      msg += `🎯 ${g.title}\n📅 ${fmtDate(g.startDate || g.date)}\n`;
      if (g.location) msg += `📍 ${g.location}\n`;
      if (g.description) msg += `📝 ${g.description.slice(0, 100)}${g.description.length > 100 ? '...' : ''}\n`;
      msg += '\n';
    });
    return msg + '🌐 https://strikeball-calendar.web.app/';
  }

  if (t.match(/прошедш|прошлые|архив/)) {
    const games = await getPast();
    if (!games.length) return '📋 Прошедших игр нет.';
    let msg = '📋 Последние прошедшие игры:\n\n';
    games.forEach(g => { msg += `• ${g.title} — ${fmtDate(g.startDate || g.date)}\n`; });
    return msg + '\n🌐 https://strikeball-calendar.web.app/';
  }

  if (t.match(/мастер|ремонт|починить|привод|сервис/)) {
    const items = await getCol('masters');
    if (!items.length) return '🔧 Мастеров пока нет в базе.';
    let msg = `🔧 Мастера по ремонту (${items.length}):\n\n`;
    items.sort((a,b) => (a.name||'').localeCompare(b.name||'','ru')).forEach(m => {
      msg += `👤 ${m.name}${m.city ? ` (${m.city})` : ''}\n`;
      if (m.desc) msg += `   ${m.desc.slice(0,80)}\n`;
      if (m.link) msg += `   ${m.link}\n`;
      msg += '\n';
    });
    return msg.trim();
  }

  if (t.match(/организатор|мастерск|провод|мероприяти/)) {
    const items = await getCol('workshops');
    if (!items.length) return '🏢 Организаторов пока нет в базе.';
    let msg = `🏢 Организаторы игр (${items.length}):\n\n`;
    items.sort((a,b) => (a.name||'').localeCompare(b.name||'','ru')).forEach(o => {
      msg += `• ${o.name}${o.city ? ` (${o.city})` : ''}\n`;
      if (o.desc) msg += `  ${o.desc.slice(0,80)}\n`;
      if (o.link) msg += `  ${o.link}\n`;
    });
    return msg.trim();
  }

  if (t.match(/клуб/)) {
    const items = await getCol('clubs');
    if (!items.length) return '🛡 Клубов пока нет в базе.';
    let msg = `🛡 Клубы (${items.length}):\n\n`;
    items.sort((a,b) => (parseInt(b.followers)||0)-(parseInt(a.followers)||0)).forEach(c => {
      msg += `• ${c.name}${c.city ? ` (${c.city})` : ''}${c.followers ? ` — ${Number(c.followers).toLocaleString('ru')} подп.` : ''}\n`;
      if (c.link) msg += `  ${c.link}\n`;
    });
    return msg.trim();
  }

  if (t.match(/команд/)) {
    const items = await getCol('polygons');
    if (!items.length) return '👥 Команд пока нет в базе.';
    let msg = `👥 Команды (${items.length}):\n\n`;
    items.sort((a,b) => (parseInt(b.followers)||0)-(parseInt(a.followers)||0)).forEach(c => {
      msg += `• ${c.name}${c.city ? ` (${c.city})` : ''}${c.followers ? ` — ${Number(c.followers).toLocaleString('ru')} подп.` : ''}\n`;
      if (c.link) msg += `  ${c.link}\n`;
    });
    return msg.trim();
  }

  if (t.match(/^правил/)) {
    return `📜 Правила страйкбола на сайте:
🌐 https://strikeball-calendar.web.app/

Быстрые разделы:
📏 лимиты · 🎯 поражение · 💥 гранаты · 🔇 аут · 🗺 зоны`;
  }

  if (t.match(/лимит|скорост|хронограф|джоул|м\/с|энерги/)) {
    return `📏 Лимиты скорости (шар 0.2г, хоп-ап «ноль»):

🏠 Здания: до 125 м/с (1.5 Дж)
🌲 Поле (автоматика): до 155 м/с (2.4 Дж)
🔫 Полуавтомат: до 170 м/с
🔩 Ручной взвод: до 190 м/с
🎯 Снайпер (>90 см, оптика): до 3 Дж

⚠️ Оружие от 155 м/с — запрещено ближе 10 м от цели.
🌐 Калькулятор: https://strikeball-calendar.web.app/`;
  }

  if (t.match(/пораж|попадани|засчит|рикошет|дружественн/)) {
    return `🎯 Правила поражения:

✅ Попадание шаром в тело или снаряжение — поражение.
❌ Щит, оружие в руках, зеркальце — не засчитывается.
❌ Рикошет (>45°) — не засчитывается.
⚠️ Дружественный огонь — засчитывается!

При поражении:
1️⃣ Прекратить стрелять
2️⃣ Обозначить голосом + поднять руку
3️⃣ Надеть красную повязку
4️⃣ Уйти в мертвяк
5️⃣ Не говорить с живыми`;
  }

  if (t.match(/гранат|пиротехник|взрыв|корсар|вог|таг/)) {
    return `💥 Правила пиротехники:

Только сертифицированная! Самодельные — запрещены (УК РФ ст. 223.1).

Радиус поражения гранаты:
🌲 Улица: 5 метров
🏠 Здание: вся комната

⚠️ 6 Корсар — только на улице.
⚠️ Светошумовые — запрещены.

Гранатомёты (Tagin, СтрайкАрт):
• Минимум 20 м от игроков
• Внутри здания по тому же зданию — запрещено`;
  }

  if (t.match(/аут|в упор|незамечен/)) {
    return `🔇 Правило аута:

Вооружённый игрок незаметно подошёл на 1–3 м и скомандовал «УБИТ» — поражение засчитывается.

✅ Несколько игроков в радиусе 2 м — один аут на всех (с выстрелами для подтверждения).
✅ Глушитель — контрольный выстрел не нужен.
По требованию: подтвердить оружие выстрелом в землю.`;
  }

  if (t.match(/зон|мертвяк|респ|безопасн/)) {
    return `🗺 Зоны мероприятия:

🔴 Игровая территория:
• Снимать защиту глаз — запрещено
• Выход за территорию = поражение

🟢 Безопасная зона:
• Очки можно снять
• Оружие без магазина
• При входе: отстегнуть магазин + 2-3 выстрела вверх`;
  }

  if (t.match(/сайт|ссылк|календарь/)) {
    return `🌐 Сайт THE GRIM TEAM:
https://strikeball-calendar.web.app/

🗓 Игры · 🔧 Мастера · 👥 Команды · 📜 Правила · 📏 Хронограф`;
  }

  if (t.match(/вк|вконтакт|группа/)) {
    return `💙 Группа ВКонтакте:\nhttps://vk.com/tgt_ekb`;
  }

  return `Не понял запрос 🤔\n\nНапишите «помощь» — покажу список команд.`;
}

app.post('/webhook', async (req, res) => {
  const body = req.body;
  if (body.secret && body.secret !== VK_SECRET) return res.status(403).send('forbidden');
  if (body.type === 'confirmation') return res.send(VK_CONFIRM);
  res.send('ok');

  if (body.type === 'message_new') {
    const msg = body.object?.message;
    if (!msg || msg.from_id < 0 || !msg.text) return;
    try {
      const reply = await getReply(msg.text);
      await send(msg.from_id, reply);
    } catch(err) {
      console.error(err.message);
      try { await send(msg.from_id, '⚠️ Ошибка. Попробуйте позже: https://strikeball-calendar.web.app/'); } catch(_) {}
    }
  }
});

app.get('/', (req, res) => res.send('THE GRIM TEAM Bot is running 🎯'));
app.listen(PORT, () => console.log(`Bot started on port ${PORT}`));
