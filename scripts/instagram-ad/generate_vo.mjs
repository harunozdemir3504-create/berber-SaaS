// scripts/instagram-ad/generate_vo.mjs
// Microsoft Edge Neural TTS (tr-TR-AhmetNeural - kalın erkek sesi) ile 7 sahne seslendirmesi üretir.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..");
const { MsEdgeTTS, OUTPUT_FORMAT } = require(path.join(root, "tmp_tts_pkg", "node_modules", "msedge-tts"));

const outDir = path.join(root, "tmp_defterden_kurtul_ad");
fs.mkdirSync(outDir, { recursive: true });

// Kalın erkek sesi: tr-TR-AhmetNeural + düşük perde (-12Hz)
const clips = [
  { id: "vo_0", rate: "+25%", pitch: "-12Hz", text: "Hâlâ randevuları deftere elle mi yazıyorsun?" },
  { id: "vo_1", rate: "+25%", pitch: "-12Hz", text: "Saatler mi karıştı, iki müşteri aynı saate mi geldi?" },
  { id: "vo_2", rate: "+25%", pitch: "-12Hz", text: "Randevu alıp gelmeyen yüzünden koltuğun mu boş kaldı?" },
  { id: "vo_3", rate: "+25%", pitch: "-12Hz", text: "Gün sonu kasa takibi defterde mi kayboluyor?" },
  { id: "vo_4", rate: "+12%", pitch: "-12Hz", text: "Müşteri linkten kendi randevusunu alır, saat çakışması sıfıra iner." },
  { id: "vo_5", rate: "+16%", pitch: "-12Hz", text: "Otuz dakika kala kendi numaranla WhatsApp'tan otomatik hatırlatma gider, gelmeyen müşteri biter." },
  { id: "vo_6", rate: "+12%", pitch: "-12Hz", text: "Gelen gelmeyen müşteri ve günlük kasa takibi tek ekranda toplanır." },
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
