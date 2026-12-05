# مؤثرات البحر (seaFx)

## الملفات وأماكنها في المستودع
| الملف | المسار في المستودع |
|---|---|
| المحرك | `src/components/seaFx.js` |
| إحداثيات كل بحر (8 ملفات) | `src/data/seaFx/alps.json` ... `winter.json` |
| صفحة المعاينة | `public/sea-fx-preview.html` |

صور البحار تبقى كما هي في `public/seas/<اسم_البحر>/` ولا يتغير فيها شيء.
لم يُعدَّل `seaScene.js` ولا أي ملف آخر من اللعبة.

## الرفع على GitHub
```bash
git checkout -b feature/sea-fx
# انسخ المجلدين src و public من هذا الأرشيف إلى جذر المشروع (ادمجهما مع الموجود)
git add src/components/seaFx.js src/data/seaFx public/sea-fx-preview.html
git commit -m "feat: sea visual effects system"
git push -u origin feature/sea-fx
```
ثم افتح Pull Request على GitHub وادمجه.
بدون سطر الأوامر: من صفحة المستودع اختر Add file ثم Upload files، وارفع المجلدات مع الحفاظ على مساراتها.

## المعاينة
```bash
npm run dev
```
افتح: `http://localhost:5173/sea-fx-preview.html?sea=paris`
(غيّر paris إلى alps أو desert أو greatwall أو italy أو pyramids أو volcano أو winter)

## الاستخدام داخل اللعبة
```js
import { createSeaFx } from './components/seaFx.js';

const fx = createSeaFx({ backCanvas, frontCanvas, onThunder: () => playThunderSound() });
const cfg = await (await fetch('/src/data/seaFx/paris.json')).json(); // أو import cfg from '../data/seaFx/paris.json'
await fx.setScene(cfg);
fx.setMode('night');                    // day | night | burned-day | burned-night
fx.setWeather({ rain: .6, lightning: true, auto: false });
fx.setQuality('high');                  // high | low
```
- `backCanvas` يوضع تحت السفن، و`frontCanvas` فوقها، وكلاهما بحجم الخلفية نفسه (cover).
- `setWeather({ lightning: 'now' })` يطلق ضربة برق واحدة فوراً.
- استدعِ `fx.destroy()` عند مغادرة المشهد.

## ملاحظات
- بحر volcano لا يملك `bg-burned-day.jpg`، فحالة «محروق نهار» تستخدم صورة النهار.
- النار موضوعة على شريط الساحل فقط (مأخوذة من حد الماء في mask.png)، والبركان يحتفظ بنار الفوهتين.
- الملف `extras/sea-fx-preview-standalone.html` نسخة تجريبية مستقلة (بدون خادم) ولا تُرفع للمستودع.
