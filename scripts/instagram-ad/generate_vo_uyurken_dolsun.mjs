// scripts/instagram-ad/generate_vo_uyurken_dolsun.mjs
// Microsoft Edge Neural TTS (tr-TR-AhmetNeural - kalın erkek sesi) ile 6 sahne seslendirmesi üretir.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..");
const { MsEdgeTTS, OUTPUT_FORMAT } = require(path.join(root, "tmp_tts_pkg", "node_modules", "msedge-tts"));

const outDir = path.join(root, "tmp_uyurken_dolsun_ad");
fs.mkdirSync(outDir, { recursive: true });

// Kalın erkek sesi: tr-TR-AhmetNeural + düşük perde (-12Hz)
const clips = [
  { id: "vo_0", rate: "+18%", pitch: "-12Hz", text: "Müşterin artık seni arayıp, 'Abi yarın 4 boş mu?' diye sormaya üşeniyor." },
  { id: "vo_1", rate: "+16%", pitch: "-12Hz", text: "Gece saat birde dükkanının şık web sitesine girer, berberini ve saatini seçer, on saniyede randevusunu alır." },
  { id: "vo_2", rate: "+12%", pitch: "-13Hz", text: "Sen uyurken bile koltuğun dolsun." },
  { id: "vo_3", rate: "+15%", pitch: "-12Hz", text: "Ertesi gün müşteriye otomatik WhatsApp hatırlatması gider." },
  { id: "vo_4", rate: "+18%", pitch: "-12Hz", text: "Sen de panelden tek bakışta kim gelecek, kim daha önce randevuyu ekmiş ve kasada ne kadar para birikmiş hepsini görürsün." },
  { id: "vo_5", rate: "+12%", pitch: "-13Hz", text: "Rakiplerinden bir adım öne geç. Dükkanına özel kurulum için DM'den SİSTEM yaz." },
];

const tts = new MsEdgeTTS();
await tts.setMetadata("tr-TR-AhmetNeural", OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);

for (const c of clips) {
  const mp3Path = path.join(outDir, `${c.id}.mp3`);
  const { audioStream } = tts.toStream(c.text, { rate: c.rate, pitch: c.pitch });
  const chunks = [];
  await new Promise((resolve, reject) => {
    audioStream.on("data", (d) => chunks.push(d));
    audioStream.on("end", resolve);
    audioStream.on("error", reject);
  });
  const buf = Buffer.concat(chunks);
  fs.writeFileSync(mp3Path, buf);
  console.log(`OK ${c.id}.mp3 (${buf.length} bytes)`);
}
