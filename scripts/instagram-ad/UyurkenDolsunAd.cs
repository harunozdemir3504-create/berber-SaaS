// VIP Randevu - Instagram Reels Reklam Videosu Renderer (Sen Uyurken Bile Koltuğun Dolsun)
// 1080x1920 (9:16), 30 fps, 22 sn, sentezlenmiş müzik + efektler + kalın erkek seslendirme
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;

public static class UyurkenDolsunAd
{
    public const int W = 1080, H = 1920, FPS = 30;
    public const double DUR = 22.0;

    static readonly Color Gold = Color.FromArgb(245, 158, 11);
    static readonly Color Gold2 = Color.FromArgb(253, 214, 99);
    static readonly Color GoldDark = Color.FromArgb(190, 105, 0);
    static readonly Color Green = Color.FromArgb(16, 185, 129);
    static readonly Color WaGreen = Color.FromArgb(37, 211, 102);
    static readonly Color Red = Color.FromArgb(239, 68, 68);
    static readonly Color RedDark = Color.FromArgb(165, 22, 22);
    static readonly Color Blue = Color.FromArgb(59, 130, 246);
    static readonly Color Indigo = Color.FromArgb(99, 102, 241);
    static readonly Color White = Color.FromArgb(255, 255, 255);
    static readonly Color Gray = Color.FromArgb(175, 175, 195);
    static readonly Color Bg = Color.FromArgb(7, 8, 14);
    static readonly Color Card = Color.FromArgb(18, 20, 30);

    static readonly FontFamily FBlack = new FontFamily("Segoe UI Black");
    static readonly FontFamily FUi = new FontFamily("Segoe UI");
    static readonly FontFamily FSemi = new FontFamily("Segoe UI Semibold");
    static readonly CultureInfo TR = CultureInfo.GetCultureInfo("tr-TR");

    // ---------------- yardımcılar ----------------
    static double Cl(double x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }
    static double P(double t, double s, double d) { return Cl((t - s) / d); }
    static double EOC(double x) { x = Cl(x); return 1 - Math.Pow(1 - x, 3); }
    static double EOB(double x) { x = Cl(x); double c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.Pow(x - 1, 3) + c1 * Math.Pow(x - 1, 2); }
    static double EIO(double x) { x = Cl(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.Pow(-2 * x + 2, 3) / 2; }
    static Color A(Color c, double a) { return Color.FromArgb((int)(Cl(a) * 255), c.R, c.G, c.B); }

    static GraphicsPath RR(float x, float y, float w, float h, float r)
    {
        var p = new GraphicsPath();
        if (r * 2 > h) r = h / 2;
        if (r * 2 > w) r = w / 2;
        if (r < 0.5f) { p.AddRectangle(new RectangleF(x, y, w, h)); return p; }
        float d = r * 2;
        p.AddArc(x, y, d, d, 180, 90);
        p.AddArc(x + w - d, y, d, d, 270, 90);
        p.AddArc(x + w - d, y + h - d, d, d, 0, 90);
        p.AddArc(x, y + h - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }
    static void FillRR(Graphics g, Brush b, float x, float y, float w, float h, float r) { using (var p = RR(x, y, w, h, r)) g.FillPath(b, p); }
    static void FillRR(Graphics g, Color c, float x, float y, float w, float h, float r) { using (var b = new SolidBrush(c)) FillRR(g, b, x, y, w, h, r); }
    static void StrokeRR(Graphics g, Color c, float pw, float x, float y, float w, float h, float r) { using (var p = RR(x, y, w, h, r)) using (var pen = new Pen(c, pw)) g.DrawPath(pen, p); }
    static void Circle(Graphics g, Color c, float cx, float cy, float r) { using (var b = new SolidBrush(c)) g.FillEllipse(b, cx - r, cy - r, 2 * r, 2 * r); }

    static void Kind(int k, out FontFamily ff, out FontStyle st)
    {
        switch (k)
        {
            case 0: ff = FBlack; st = FontStyle.Regular; break;
            case 1: ff = FUi; st = FontStyle.Bold; break;
            case 2: ff = FSemi; st = FontStyle.Regular; break;
            default: ff = FUi; st = FontStyle.Regular; break;
        }
    }

    static GraphicsPath MakeText(string s, int kind, float size, float x, float y, int align, double scale, float maxW)
    {
        var p = new GraphicsPath();
        FontFamily ff; FontStyle st; Kind(kind, out ff, out st);
        using (var sf = new StringFormat(StringFormat.GenericTypographic))
        {
            sf.Alignment = StringAlignment.Center;
            sf.LineAlignment = StringAlignment.Center;
            p.AddString(s, ff, (int)st, size, new PointF(0, 0), sf);
        }
        RectangleF b = p.GetBounds();
        if (b.Width <= 0) return p;
        float fit = 1f;
        if (maxW > 0 && b.Width > maxW) fit = maxW / b.Width;
        float sc = (float)scale * fit;
        float ox = align == 1 ? -(b.X + b.Width / 2) : (align == 0 ? -b.X : -(b.X + b.Width));
        float oy = -(b.Y + b.Height / 2);
        using (var m = new Matrix())
        {
            m.Translate(x, y); m.Scale(sc, sc); m.Translate(ox, oy);
            p.Transform(m);
        }
        return p;
    }

    static void Text(Graphics g, string s, int kind, float size, Color col, float x, float y,
        int align = 1, double scale = 1, double alpha = 1, float maxW = 0,
        double glow = 0, Color glowCol = default(Color), float outW = 0, Color outCol = default(Color))
    {
        if (alpha <= 0.003 || scale <= 0.01 || string.IsNullOrEmpty(s)) return;
        using (var p = MakeText(s, kind, size, x, y, align, scale, maxW))
        {
            if (glow > 0)
            {
                Color gc = glowCol.A == 0 ? col : glowCol;
                foreach (float w in new float[] { 40, 24, 12 })
                    using (var pen = new Pen(A(gc, glow * alpha * 0.14), w)) { pen.LineJoin = LineJoin.Round; g.DrawPath(pen, p); }
            }
            if (outW > 0)
                using (var pen = new Pen(A(outCol, alpha), outW)) { pen.LineJoin = LineJoin.Round; g.DrawPath(pen, p); }
            using (var b = new SolidBrush(A(col, alpha * col.A / 255.0))) g.FillPath(b, p);
        }
    }

    static void Orb(Graphics g, float cx, float cy, float r, Color c, double a)
    {
        if (a <= 0.002) return;
        using (var path = new GraphicsPath())
        {
            path.AddEllipse(cx - r, cy - r, 2 * r, 2 * r);
            using (var b = new PathGradientBrush(path))
            {
                b.CenterColor = A(c, a);
                b.SurroundColors = new[] { Color.FromArgb(0, c.R, c.G, c.B) };
                var bl = new Blend();
                bl.Factors = new float[] { 0f, 0.16f, 0.48f, 1f };
                bl.Positions = new float[] { 0f, 0.35f, 0.7f, 1f };
                b.Blend = bl;
                g.FillPath(b, path);
            }
        }
    }

    static void Check(Graphics g, float cx, float cy, float size, Color c, double prog, float pw)
    {
        if (prog <= 0) return;
        PointF a = new PointF(cx - 0.45f * size, cy + 0.02f * size);
        PointF b = new PointF(cx - 0.12f * size, cy + 0.33f * size);
        PointF d = new PointF(cx + 0.5f * size, cy - 0.35f * size);
        using (var pen = new Pen(c, pw))
        {
            pen.StartCap = LineCap.Round; pen.EndCap = LineCap.Round; pen.LineJoin = LineJoin.Round;
            double p1 = Cl(prog / 0.4), p2 = Cl((prog - 0.4) / 0.6);
            PointF m1 = new PointF(a.X + (b.X - a.X) * (float)p1, a.Y + (b.Y - a.Y) * (float)p1);
            g.DrawLine(pen, a, m1);
            if (p2 > 0)
            {
                PointF m2 = new PointF(b.X + (d.X - b.X) * (float)p2, b.Y + (d.Y - b.Y) * (float)p2);
                g.DrawLine(pen, b, m2);
            }
        }
    }

    static void Crown(Graphics g, float cx, float cy, float sc, float ang, double alpha)
    {
        if (sc <= 0.01 || alpha <= 0) return;
        var st = g.Save();
        g.TranslateTransform(cx, cy); g.RotateTransform(ang); g.ScaleTransform(sc, sc);
        PointF[] pts = {
            new PointF(-180, 80), new PointF(-215, -95), new PointF(-95, 0), new PointF(0, -135),
            new PointF(95, 0), new PointF(215, -95), new PointF(180, 80)
        };
        using (var lg = new LinearGradientBrush(new PointF(0, -140), new PointF(0, 145), A(Gold2, alpha), A(GoldDark, alpha)))
        {
            g.FillPolygon(lg, pts);
            FillRR(g, lg, -188, 92, 376, 50, 16);
        }
        Circle(g, A(Gold2, alpha), -215, -95, 24);
        Circle(g, A(Gold2, alpha), 0, -135, 26);
        Circle(g, A(Gold2, alpha), 215, -95, 24);
        Circle(g, A(Red, alpha), -95, 117, 12);
        Circle(g, A(Green, alpha), 0, 117, 14);
        Circle(g, A(Red, alpha), 95, 117, 12);
        g.Restore(st);
    }

    static void IconMoon(Graphics g, float cx, float cy, float r, Color c, Color bgCut, double alpha)
    {
        if (alpha <= 0.01) return;
        Circle(g, A(c, alpha), cx, cy, r);
        Circle(g, bgCut, cx + r * 0.42f, cy - r * 0.25f, r * 0.85f);
    }

    static void IconWarning(Graphics g, float cx, float cy, float r, double alpha, float rot = 0)
    {
        if (alpha <= 0.01 || r <= 1) return;
        var st = g.Save();
        g.TranslateTransform(cx, cy);
        g.RotateTransform(rot);
        PointF[] tri = {
            new PointF(0, -r),
            new PointF(r * 0.96f, r * 0.78f),
            new PointF(-r * 0.96f, r * 0.78f)
        };
        using (var gp = new GraphicsPath())
        {
            gp.AddPolygon(tri);
            using (var b = new LinearGradientBrush(new PointF(0, -r), new PointF(0, r), A(Red, alpha), A(RedDark, alpha)))
                g.FillPath(b, gp);
            using (var pen = new Pen(A(White, 0.92 * alpha), Math.Max(3f, r * 0.11f)))
            {
                pen.LineJoin = LineJoin.Round;
                g.DrawPath(pen, gp);
            }
        }
        using (var pen = new Pen(A(White, alpha), Math.Max(3.5f, r * 0.18f)))
        {
            pen.StartCap = pen.EndCap = LineCap.Round;
            g.DrawLine(pen, 0, -r * 0.35f, 0, r * 0.16f);
        }
        Circle(g, A(White, alpha), 0, r * 0.44f, Math.Max(2.5f, r * 0.105f));
        g.Restore(st);
    }

    static void IconChat(Graphics g, float cx, float cy, float r, Color c, Color inner)
    {
        Circle(g, c, cx, cy, r);
        using (var b = new SolidBrush(c))
            g.FillPolygon(b, new[] { new PointF(cx - r * 0.75f, cy + r * 0.45f), new PointF(cx - r * 1.05f, cy + r * 1.1f), new PointF(cx - r * 0.1f, cy + r * 0.92f) });
        Check(g, cx, cy, r * 0.95f, inner, 1, r * 0.22f);
    }

    static void IconPhoneHandset(Graphics g, float cx, float cy, float r, Color c, double alpha, float rot = 0)
    {
        var st = g.Save();
        g.TranslateTransform(cx, cy);
        g.RotateTransform(rot);
        using (var pen = new Pen(A(c, alpha), r * 0.30f))
        {
            pen.StartCap = pen.EndCap = LineCap.Round;
            g.DrawArc(pen, -r, -r * 0.25f, r * 2, r * 1.45f, 200, 140);
        }
        FillRR(g, A(c, alpha), -r * 1.08f, r * 0.08f, r * 0.52f, r * 0.34f, r * 0.14f);
        FillRR(g, A(c, alpha), r * 0.56f, r * 0.08f, r * 0.52f, r * 0.34f, r * 0.14f);
        g.Restore(st);
    }

    static void IconPaperPlane(Graphics g, float cx, float cy, float r, Color c, double alpha)
    {
        var st = g.Save();
        g.TranslateTransform(cx, cy);
        PointF[] pts = {
            new PointF(-r, -r * 0.25f),
            new PointF(r, -r * 0.85f),
            new PointF(r * 0.25f, r * 0.95f),
            new PointF(-r * 0.12f, r * 0.12f)
        };
        using (var b = new SolidBrush(A(c, alpha))) g.FillPolygon(b, pts);
        using (var pen = new Pen(A(Color.FromArgb(20, 15, 5), alpha * 0.65), 3f))
            g.DrawLine(pen, -r * 0.12f, r * 0.12f, r, -r * 0.85f);
        g.Restore(st);
    }

    static void Phone(Graphics g, float cx, float cy, float w, float h, float angle, Action<Graphics> screen)
    {
        var st = g.Save();
        g.TranslateTransform(cx, cy);
        g.RotateTransform(angle);
        FillRR(g, Color.FromArgb(135, 0, 0, 0), -w / 2 + 16, -h / 2 + 30, w, h, 64);
        using (var lg = new LinearGradientBrush(new PointF(-w / 2, -h / 2), new PointF(w / 2, h / 2), Gold2, Color.FromArgb(110, 62, 8)))
            FillRR(g, lg, -w / 2 - 7, -h / 2 - 7, w + 14, h + 14, 70);
        FillRR(g, Color.FromArgb(12, 12, 18), -w / 2, -h / 2, w, h, 64);
        using (var sp = RR(-w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 52))
        {
            using (var lg = new LinearGradientBrush(new PointF(0, -h / 2), new PointF(0, h / 2), Color.FromArgb(24, 26, 40), Color.FromArgb(10, 11, 18)))
                g.FillPath(lg, sp);
            var st2 = g.Save();
            g.SetClip(sp, CombineMode.Intersect);
            if (screen != null) screen(g);
            g.Restore(st2);
        }
        FillRR(g, Color.Black, -58, -h / 2 + 24, 116, 28, 14);
        g.Restore(st);
    }

    static void CaptionBox(Graphics g, string[] lines, Color accent, double enterP, double exitAlpha, float centerY)
    {
        if (exitAlpha <= 0.01) return;
        double sc = 0.86 + 0.14 * EOB(enterP);
        double al = Cl(enterP * 2.2) * exitAlpha;
        float lineH = 56;
        float h = lines.Length * lineH + 54;
        float w = 960;
        var st = g.Save();
        g.TranslateTransform(540, centerY);
        g.ScaleTransform((float)sc, (float)sc);
        FillRR(g, A(Color.FromArgb(10, 11, 18), 0.90 * al), -w / 2, -h / 2, w, h, 30);
        StrokeRR(g, A(accent, 0.85 * al), 3.5f, -w / 2, -h / 2, w, h, 30);
        float startY = -((lines.Length - 1) * lineH) / 2f;
        for (int i = 0; i < lines.Length; i++)
        {
            Text(g, lines[i], 0, 42, White, 0, startY + i * lineH, align: 1, alpha: al, maxW: w - 64);
        }
        g.Restore(st);
    }

    static void HeaderBrand(Graphics g, double alpha)
    {
        if (alpha <= 0.01) return;
        FillRR(g, A(Card, 0.88 * alpha), 270, 84, 540, 68, 34);
        StrokeRR(g, A(Gold, 0.65 * alpha), 2.5f, 270, 84, 540, 68, 34);
        Crown(g, 336, 118, 0.14f, 0, alpha);
        Text(g, "VİP RANDEVU SİSTEMİ", 0, 31, Gold2, 565, 119, alpha: alpha, maxW: 410);
    }

    // ---------------- arka plan ----------------
    static float[] px, py, psz, pspd, pph;
    static void InitParticles()
    {
        var rnd = new Random(29);
        int n = 60;
        px = new float[n]; py = new float[n]; psz = new float[n]; pspd = new float[n]; pph = new float[n];
        for (int i = 0; i < n; i++)
        {
            px[i] = (float)rnd.NextDouble();
            py[i] = (float)rnd.NextDouble();
            psz[i] = 2 + (float)rnd.NextDouble() * 5;
            pspd[i] = 0.35f + (float)rnd.NextDouble();
            pph[i] = (float)(rnd.NextDouble() * 6.28);
        }
    }

    static void DrawBg(Graphics g, double t, double pulse)
    {
        g.Clear(Bg);
        if (t < 3.20)
        {
            // Sahne 1: Kırmızı / karanlık gerilim
            Orb(g, 540, 740, 640, Red, 0.24 + 0.12 * pulse);
            Orb(g, 190, 1450, 420, RedDark, 0.18);
        }
        else if (t < 9.80)
        {
            // Sahne 2: Gece 01:00 şık gece mavisi + altın lüks
            Orb(g, 240, 420, 560, Indigo, 0.20 + 0.08 * pulse);
            Orb(g, 820, 1150, 620, Gold, 0.16 + 0.10 * pulse);
            Orb(g, 540, 880, 520, Blue, 0.10);
        }
        else if (t < 17.60)
        {
            // Sahne 3: Kontrol Sende (WhatsApp yeşili + Altın panel)
            Orb(g, 260, 520, 520, WaGreen, 0.16 + 0.08 * pulse);
            Orb(g, 820, 1280, 560, Gold, 0.18 + 0.10 * pulse);
        }
        else
        {
            // Sahne 4: Kapanış altın lüks
            Orb(g, 540, 760, 720, Gold, 0.24 + 0.12 * pulse);
            Orb(g, 540, 1340, 520, Gold2, 0.14);
        }

        // Altın / yıldız parçacıkları
        for (int i = 0; i < px.Length; i++)
        {
            float y = (float)(((py[i] - t * pspd[i] * 0.055) % 1.0 + 1.0) % 1.0) * H;
            float x = px[i] * W + (float)Math.Sin(t * 1.4 + pph[i]) * 18;
            double tw = 0.25 + 0.65 * Math.Abs(Math.Sin(t * 2.5 + pph[i]));
            Color pc = t < 3.20 ? (i % 3 == 0 ? Red : White) : (i % 3 == 0 ? White : Gold2);
            Circle(g, A(pc, tw * 0.45), x, y, psz[i]);
        }
    }

    // ---------------- SAHNE 1 (0.00 - 3.20 sn): KANCA ----------------
    static void Scene1(Graphics g, double t)
    {
        double exit = 1 - P(t, 2.92, 0.28);

        // Üst kırmızı uyarı şeridi
        float topPulse = (float)(1 + 0.04 * Math.Sin(t * 22));
        var stTop = g.Save();
        g.TranslateTransform(540, 152);
        g.ScaleTransform(topPulse, topPulse);
        FillRR(g, A(Red, 0.92 * exit), -310, -40, 620, 80, 40);
        StrokeRR(g, A(White, 0.7 * exit), 3, -310, -40, 620, 80, 40);
        IconWarning(g, -245, 0, 24, exit);
        Text(g, "GERÇEKLERLE YÜZLEŞ", 0, 38, White, 24, 1, alpha: exit, maxW: 480);
        g.Restore(stTop);

        // Ortada titreyen telefon / arama iptal kartı
        float vib = (float)(Math.Sin(t * 58) * 9 * (1 - P(t, 1.8, 0.5)));
        Phone(g, 540 + vib, 785, 520, 860, (float)(Math.Sin(t * 32) * 1.8 * (1 - P(t, 1.8, 0.5))), s =>
        {
            Text(s, "ARAMA EKRANI", 1, 22, Gray, 0, -345, alpha: exit);
            Text(s, "Salonunu Aramak...", 0, 34, White, 0, -302, alpha: exit);

            // Müşteri konuşma balonu
            double bp = EOB(P(t, 0.25, 0.35));
            var sb = s.Save();
            s.TranslateTransform(0, -140);
            s.ScaleTransform((float)bp, (float)bp);
            FillRR(s, Color.FromArgb(40, 42, 58), -215, -92, 430, 184, 28);
            StrokeRR(s, A(Gold, 0.6), 2.5f, -215, -92, 430, 184, 28);
            Text(s, "\"Abi yarın 4 boş mu?\"", 0, 35, Gold2, 0, -24, maxW: 385);
            Text(s, "Telefon aç · Bekle · Sor...", 2, 24, Gray, 0, 36, maxW: 380);
            s.Restore(sb);

            // Büyük kırmızı Arama İptal / Üşengeçlik durumu
            double xp = P(t, 1.35, 0.32);
            Circle(s, Color.FromArgb(180, 26, 26), 0, 115, 76);
            StrokeRR(s, A(Red, 0.8), 6, -90, 25, 180, 180, 90);
            IconPhoneHandset(s, 0, 112, 42, White, 1.0, 0);

            if (xp > 0)
            {
                float xs = (float)EOB(xp);
                var sx = s.Save();
                s.TranslateTransform(0, 265);
                s.ScaleTransform(xs, xs);
                FillRR(s, Red, -200, -48, 400, 96, 24);
                StrokeRR(s, White, 3, -200, -48, 400, 96, 24);
                Text(s, "ARAMAYA ÜŞENDİ!", 0, 35, White, 0, 0, maxW: 365);
                s.Restore(sx);
            }
            else
            {
                Text(s, "Aramaktan vazgeçti...", 2, 26, Red, 0, 255);
            }
        });

        // Köşelerde uyarı rozetleri
        float wp = (float)EOB(P(t, 0.35, 0.25));
        IconWarning(g, 155, 430, 52 * wp, 0.9 * exit, -12);
        IconWarning(g, 925, 470, 46 * wp, 0.9 * exit, 14);
        IconWarning(g, 915, 1100, 56 * wp, 0.9 * exit, -8);

        // Alt tam kanca metni
        CaptionBox(g, new[] {
            "Müşterin artık seni arayıp",
            "'Abi yarın 4 boş mu?' diye",
            "sormaya üşeniyor."
        }, Red, P(t, 0.05, 0.28), exit, 1480);

        // Altın geçiş ışığı (2.90 - 3.20 sn)
        double sw = P(t, 2.90, 0.30);
        if (sw > 0)
        {
            float sx = (float)(-300 + EIO(sw) * 1680);
            using (var b = new LinearGradientBrush(new PointF(sx - 180, 0), new PointF(sx + 180, 0), Color.FromArgb(0, Gold2), Color.FromArgb(225, Gold2)))
                g.FillRectangle(b, sx - 180, 0, 360, H);
        }
    }

    // ---------------- SAHNE 2 (3.20 - 9.80 sn): AKIŞ — GECE 01:00 ONLINE RANDEVU ----------------
    static void Scene2(Graphics g, double u)
    {
        double enter = P(u, 0, 0.38);
        double exit = 1 - P(u, 6.32, 0.28);

        // Gece 01:00 Saat Rozeti
        float topY = 232 + (float)((1 - EOC(enter)) * 35);
        FillRR(g, A(Color.FromArgb(24, 28, 52), 0.95 * exit), 165, topY - 40, 750, 80, 40);
        StrokeRR(g, A(Gold2, 0.85 * exit), 3, 165, topY - 40, 750, 80, 40);
        IconMoon(g, 224, topY, 20, Gold2, Color.FromArgb(24, 28, 52), exit);
        Text(g, "GECE 01:00  ·  10 SANİYEDE RANDEVU", 0, 31, White, 565, topY + 1, alpha: exit, maxW: 640);

        // Telefon: Dükkanın şık web sitesi
        float pcy = 815 + (float)((1 - EOC(P(u, 0.04, 0.42))) * 260);
        bool barberPicked = u >= 1.35;
        bool timePicked = u >= 2.65;
        bool confirmed = u >= 3.65;

        Phone(g, 540, pcy, 550, 920, 0, s =>
        {
            // Site URL bar
            FillRR(s, Color.FromArgb(30, 33, 48), -225, -390, 450, 52, 26);
            Circle(s, Green, -196, -364, 9);
            Text(s, "viprandevusistemi.com.tr/salonun", 1, 22, White, -172, -364, align: 0, maxW: 380);

            Text(s, "KRAL BERBER SALONU", 0, 30, Gold2, 0, -304);
            Text(s, "7/24 Online Randevu", 2, 22, Gray, 0, -268);

            // 1. Adım: Berber Seçimi
            Text(s, "1. Berberini Seç", 1, 24, Gold, -222, -214, align: 0);
            string[] barbers = { "Usta Kemal", "Usta Burak", "Usta Mert" };
            for (int i = 0; i < 3; i++)
            {
                float bx = -152 + i * 152;
                float by = -142;
                bool sel = (i == 0 && barberPicked);
                float sc = sel ? (float)EOB(P(u, 1.35, 0.24)) : 1f;
                FillRR(s, sel ? Gold : Color.FromArgb(36, 38, 54), bx - 68 * sc, by - 42 * sc, 136 * sc, 84 * sc, 18);
                if (!sel) StrokeRR(s, Color.FromArgb(60, 64, 88), 2, bx - 68, by - 42, 136, 84, 18);
                Text(s, barbers[i], 0, 20, sel ? Color.FromArgb(20, 15, 5) : White, bx, by - 6, maxW: 122);
                Text(s, sel ? "SEÇİLDİ ✓" : "Müsait", 1, 16, sel ? Color.FromArgb(40, 26, 4) : Green, bx, by + 22);
            }

            // 2. Adım: Saat Seçimi (Yarın)
            Text(s, "2. Saatini Seç (Yarın)", 1, 24, Gold, -222, -52, align: 0);
            string[] slots = { "14:00", "15:00", "16:00", "17:00", "18:00", "19:00" };
            bool[] full = { true, false, false, false, true, false };
            for (int i = 0; i < 6; i++)
            {
                int col = i % 3, row = i / 3;
                float bx = -152 + col * 152;
                float by = 18 + row * 78;
                bool sel = (i == 2 && timePicked); // 16:00 (Yarın 4!)
                if (sel)
                {
                    float sc = (float)EOB(P(u, 2.65, 0.24));
                    FillRR(s, Gold, bx - 68 * sc, by - 30 * sc, 136 * sc, 60 * sc, 15);
                    Text(s, slots[i], 0, 28, Color.FromArgb(20, 15, 5), bx, by);
                }
                else
                {
                    FillRR(s, full[i] ? Color.FromArgb(24, 25, 34) : Color.FromArgb(42, 44, 62), bx - 66, by - 28, 132, 56, 14);
                    Text(s, full[i] ? slots[i] : slots[i], 1, 25, full[i] ? Color.FromArgb(95, 95, 115) : White, bx, by);
                }
            }

            // Onayla Butonu
            bool ready = timePicked;
            FillRR(s, ready ? Green : Color.FromArgb(48, 50, 68), -220, 185, 440, 80, 24);
            Text(s, "RANDEVUYU ONAYLA", 0, 28, White, 0, 225, alpha: ready ? 1 : 0.5);

            // Alt bilgi
            Text(s, "⏱ Ortalama işlem süresi: 10 saniye", 2, 21, Gold2, 0, 305);

            // Dokunma animasyonu (parmak)
            double fa = P(u, 0.80, 0.15) * (1 - P(u, 3.65, 0.18));
            if (fa > 0)
            {
                float fx, fy;
                if (u < 1.85)
                {
                    double m = EIO(P(u, 0.80, 0.50));
                    fx = (float)(160 + (-152 - 160) * m);
                    fy = (float)(280 + (-142 - 280) * m);
                }
                else if (u < 3.05)
                {
                    double m = EIO(P(u, 1.95, 0.65));
                    fx = (float)(-152 + (152 + 152) * m);
                    fy = (float)(-142 + (18 + 142) * m);
                }
                else
                {
                    double m = EIO(P(u, 3.10, 0.45));
                    fx = (float)(152 + (0 - 152) * m);
                    fy = (float)(18 + (225 - 18) * m);
                }
                Circle(s, A(White, 0.30 * fa), fx, fy, 42);
                Circle(s, A(White, 0.90 * fa), fx, fy, 22);
            }

            // Onay overlay (u >= 3.65)
            double cp = P(u, 3.65, 0.32);
            if (cp > 0)
            {
                using (var b = new SolidBrush(A(Color.Black, 0.68 * Cl(cp * 2.4)))) s.FillRectangle(b, -290, -470, 580, 940);
                var st = s.Save();
                float cs = (float)EOB(cp);
                s.TranslateTransform(0, -10); s.ScaleTransform(cs, cs);
                FillRR(s, Green, -210, -175, 420, 350, 36);
                Circle(s, White, 0, -72, 60);
                Check(s, 0, -72, 58, Green, P(u, 3.78, 0.28), 13);
                Text(s, "RANDEVU ALINDI!", 0, 40, White, 0, 32);
                Text(s, "Usta Kemal · Yarın 16:00", 1, 26, White, 0, 88);
                Text(s, "01:00 · 10 sn'de tamam", 2, 22, Color.FromArgb(220, 255, 238), 0, 130);
                s.Restore(st);
            }
        });

        // 4.65 - 6.60 sn (video 7.85 - 9.80 sn): "SEN UYURKEN BİLE KOLTUĞUN DOLSUN" vurgulu altın rozet
        double heroP = P(u, 4.65, 0.35);
        if (heroP > 0)
        {
            var sh = g.Save();
            float hs = (float)EOB(heroP);
            g.TranslateTransform(540, 1275);
            g.ScaleTransform(hs, hs);
            FillRR(g, A(Gold, 0.96 * exit), -430, -64, 860, 128, 32);
            StrokeRR(g, A(White, 0.92 * exit), 4, -430, -64, 860, 128, 32);
            Text(g, "7/24 OTOMATİK RANDEVU · KOLTUĞUN DOLDU!", 0, 36, Color.FromArgb(18, 14, 4), 0, 0, alpha: exit, maxW: 810);
            g.Restore(sh);
        }

        // Alt yazı (akış -> punchline)
        if (u < 4.65)
        {
            CaptionBox(g, new[] {
                "Gece 01:00'de şık web sitene girer,",
                "berberini ve saatini 10 sn'de seçer."
            }, Gold, P(u, 0.08, 0.30), exit, 1495);
        }
        else
        {
            CaptionBox(g, new[] {
                "Sen uyurken bile",
                "koltuğun dolsun."
            }, Gold2, P(u, 4.65, 0.25), exit, 1495);
        }
    }

    // ---------------- SAHNE 3A (9.80 - 12.60 sn): ERTESİ GÜN WHATSAPP HATIRLATMA ----------------
    static void Scene3A(Graphics g, double u)
    {
        double enter = P(u, 0, 0.32);
        double exit = 1 - P(u, 2.52, 0.28);

        Text(g, "ERTESİ GÜN · OTOMATİK WHATSAPP", 0, 48, WaGreen, 540, 236, scale: EOB(P(u, 0, 0.3)), alpha: enter * exit, maxW: 960, glow: 0.7);

        // Üst Zamanlayıcı Kartı
        float topY = 308 + (float)((1 - EOC(enter)) * 55);
        FillRR(g, A(Card, 0.96 * exit), 90, topY, 900, 200, 34);
        StrokeRR(g, A(Gold, 0.65 * exit), 3, 90, topY, 900, 200, 34);
        Text(g, "OTOMATİK HATIRLATMA SİSTEMİ", 1, 26, Gold2, 138, topY + 50, align: 0, alpha: exit);
        FillRR(g, A(Green, 0.22 * exit), 695, topY + 26, 255, 48, 24);
        StrokeRR(g, A(Green, exit), 2, 695, topY + 26, 255, 48, 24);
        Text(g, "30 DK KALA", 0, 25, White, 822, topY + 50, alpha: exit);
        Text(g, "16:00 · Murat K. (Usta Kemal)", 0, 38, White, 138, topY + 128, align: 0, alpha: exit, maxW: 800);

        // WhatsApp Mesaj Balonu
        double mp1 = P(u, 0.35, 0.32);
        if (mp1 > 0)
        {
            var st = g.Save();
            float ms = (float)EOB(mp1);
            g.TranslateTransform(540, 710);
            g.ScaleTransform(ms, ms);
            FillRR(g, A(Color.FromArgb(11, 78, 63), 0.97 * exit), -450, -145, 900, 290, 36);
            StrokeRR(g, A(WaGreen, 0.88 * exit), 3.5f, -450, -145, 900, 290, 36);
            IconChat(g, -372, -60, 42, WaGreen, White);
            Text(g, "Kral Berber · WhatsApp", 0, 34, WaGreen, -305, -80, align: 0, alpha: exit);
            Text(g, "15:30 · Otomatik Gönderildi ✓✓", 2, 24, Color.FromArgb(190, 238, 222), -305, -40, align: 0, alpha: exit);
            Text(g, "\"Merhaba Murat Bey, 16:00 randevunuza", 1, 34, White, -405, 32, align: 0, alpha: exit, maxW: 820);
            Text(g, "30 dakika kaldı. Salonumuzda bekliyoruz!\"", 1, 34, White, -405, 82, align: 0, alpha: exit, maxW: 820);
            g.Restore(st);
        }

        // Müşteri yanıtı
        double mp2 = P(u, 1.15, 0.32);
        if (mp2 > 0)
        {
            var st = g.Save();
            float ms = (float)EOB(mp2);
            g.TranslateTransform(645, 975);
            g.ScaleTransform(ms, ms);
            FillRR(g, A(Color.FromArgb(28, 32, 46), 0.97 * exit), -345, -76, 690, 152, 32);
            StrokeRR(g, A(Color.FromArgb(95, 105, 130), 0.75 * exit), 2.5f, -345, -76, 690, 152, 32);
            Text(g, "Murat K. · Müşteri", 1, 25, Gold2, -305, -36, align: 0, alpha: exit);
            Text(g, "\"Teşekkürler ustam, yoldayım!\"", 0, 34, White, -305, 18, align: 0, alpha: exit, maxW: 620);
            g.Restore(st);
        }

        CaptionBox(g, new[] {
            "Ertesi gün müşteriye otomatik",
            "WhatsApp hatırlatması gider."
        }, WaGreen, P(u, 0.08, 0.28), exit, 1495);
    }

    // ---------------- SAHNE 3B (12.60 - 17.60 sn): KONTROL SENDE — BERBER PANELİ ----------------
    static void Scene3B(Graphics g, double u)
    {
        double enter = P(u, 0, 0.35);
        double exit = 1 - P(u, 4.72, 0.28);

        Text(g, "KONTROL SENDE · TEK BAKIŞTA", 0, 50, Gold2, 540, 232, scale: EOB(P(u, 0, 0.30)), alpha: enter * exit, maxW: 940, glow: 0.7);

        float py = 292 + (float)((1 - EOC(enter)) * 80);
        FillRR(g, A(Card, 0.96 * exit), 70, py, 940, 975, 42);
        StrokeRR(g, A(Gold, 0.7 * exit), 3.5f, 70, py, 940, 975, 42);

        Text(g, "BERBER YÖNETİM PANELİ · BUGÜN", 0, 30, Gold2, 118, py + 56, align: 0, alpha: exit);
        FillRR(g, A(Green, 0.22 * exit), 775, py + 32, 190, 48, 24);
        Text(g, "CANLI", 0, 25, Green, 870, py + 56, alpha: exit);

        // 1) KASA TOPLAMI KARTI
        float kasaY = py + 112;
        FillRR(g, A(Color.FromArgb(14, 42, 35), exit), 110, kasaY, 860, 210, 30);
        StrokeRR(g, A(Green, 0.85 * exit), 3, 110, kasaY, 860, 210, 30);
        Text(g, "KASADA BİRİKEN (GÜNLÜK TOPLAM)", 1, 26, Color.FromArgb(180, 235, 210), 540, kasaY + 46, alpha: exit);
        double kasaVal = 7850 * EOC(P(u, 0.35, 2.2));
        double kasaRound = Math.Round(kasaVal / 50) * 50;
        double kPop = u > 2.60 ? 1 + 0.08 * Math.Exp(-(u - 2.60) * 8) : 1.0;
        Text(g, kasaRound.ToString("N0", TR) + " ₺", 0, 112, Green, 540, kasaY + 132, scale: kPop, alpha: exit, glow: 0.85);

        // 2) KİM GELECEK & KİM DAHA ÖNCE EKMİŞ LİSTESİ
        Text(g, "GÜNÜN RANDEVULARI & MÜŞTERİ GEÇMİŞİ", 1, 24, Gray, 118, py + 372, align: 0, alpha: exit);

        string[] rTime = { "16:00", "17:00", "17:30", "18:30" };
        string[] rName = { "Murat Kaya", "Ali Yılmaz", "Can Tekin", "Emre Şahin" };
        string[] rSub  = { "Saç + Sakal · 500 ₺", "Saç Kesimi · 350 ₺", "Daha önce 2 kez ekmiş!", "Saç + Sakal · 500 ₺" };
        string[] rTag  = { "GELECEK ✓", "GELECEK ✓", "⚠ EKMİŞ / RİSKLİ", "ONAYLI ✓" };

        for (int i = 0; i < 4; i++)
        {
            double rp = EOC(P(u, 0.25 + i * 0.22, 0.32));
            float off = (float)((1 - rp) * 160);
            float ry = py + 455 + i * 124;
            bool isNoShow = (i == 2);

            Color rowBg = isNoShow ? Color.FromArgb(56, 18, 24) : Color.FromArgb(28, 31, 44);
            FillRR(g, A(rowBg, rp * exit), 110 + off, ry - 48, 860, 102, 24);
            if (isNoShow)
            {
                double warnPulse = 0.7 + 0.3 * Math.Sin(u * 14);
                StrokeRR(g, A(Red, warnPulse * rp * exit), 3.5f, 110 + off, ry - 48, 860, 102, 24);
            }
            else
            {
                StrokeRR(g, A(Color.FromArgb(52, 56, 76), rp * exit), 1.8f, 110 + off, ry - 48, 860, 102, 24);
            }

            Text(g, rTime[i], 0, 32, isNoShow ? Red : Gold2, 142 + off, ry - 12, align: 0, alpha: rp * exit);
            Text(g, rName[i], 0, 32, White, 275 + off, ry - 14, align: 0, alpha: rp * exit, maxW: 320);
            Text(g, rSub[i], 2, 22, isNoShow ? Color.FromArgb(255, 170, 170) : Gray, 275 + off, ry + 24, align: 0, alpha: rp * exit, maxW: 340);

            Color tagBg = isNoShow ? Red : (i < 2 ? Color.FromArgb(16, 138, 96) : Color.FromArgb(46, 86, 160));
            FillRR(g, A(tagBg, rp * exit), 640 + off, ry - 26, 305, 52, 26);
            Text(g, rTag[i], 0, 23, White, 792 + off, ry, alpha: rp * exit, maxW: 280);
        }

        CaptionBox(g, new[] {
            "Kim gelecek, kim daha önce ekmiş ve",
            "kasada ne kadar birikmiş tek bakışta gör."
        }, Gold, P(u, 0.10, 0.30), exit, 1495);
    }

    // ---------------- SAHNE 4 (17.60 - 22.00 sn): KAPANIŞ / CTA ----------------
    static void Scene4(Graphics g, double u)
    {
        double enter = P(u, 0, 0.40);

        // Büyük Altın Taç
        float crownSc = (float)(0.58 * EOB(P(u, 0.0, 0.42)));
        Crown(g, 540, 390, crownSc, (float)(Math.Sin(u * 2.4) * 3.5), enter);

        // Ana Başlık
        Text(g, "RAKİPLERİNDEN", 0, 74, White, 540, 620, scale: EOB(P(u, 0.15, 0.35)), alpha: enter, maxW: 940);
        Text(g, "1 ADIM ÖNE GEÇ", 0, 92, Gold2, 540, 725, scale: EOB(P(u, 0.28, 0.38)), alpha: enter, maxW: 960, glow: 0.95);

        // Ortada DM CTA Kartı
        double cardP = P(u, 0.55, 0.40);
        if (cardP > 0)
        {
            var st = g.Save();
            float cs = (float)EOB(cardP);
            g.TranslateTransform(540, 1085);
            g.ScaleTransform(cs, cs);
            FillRR(g, A(Card, 0.96), -455, -215, 910, 430, 44);
            StrokeRR(g, A(Gold, 0.9), 4, -455, -215, 910, 430, 44);

            Text(g, "DÜKKANINA ÖZEL KURULUM İÇİN", 1, 34, Gray, 0, -135, maxW: 830);

            // Nabız atan Altın DM Butonu
            float bp = (float)(1 + 0.045 * Math.Sin(u * 9.5));
            var sb = g.Save();
            g.TranslateTransform(0, 12);
            g.ScaleTransform(bp, bp);
            using (var lg = new LinearGradientBrush(new PointF(-380, -68), new PointF(380, 68), Gold2, Gold))
                FillRR(g, lg, -380, -68, 760, 136, 68);
            StrokeRR(g, White, 4, -380, -68, 760, 136, 68);
            IconPaperPlane(g, -295, 0, 30, Color.FromArgb(20, 15, 5), 1.0);
            Text(g, "DM'DEN  'SİSTEM'  YAZ", 0, 50, Color.FromArgb(20, 14, 4), 28, 2, maxW: 620);
            g.Restore(sb);

            Text(g, "Aynı gün kurulum · Sana özel randevu linki", 2, 28, Gold2, 0, 145, maxW: 820);
            g.Restore(st);
        }

        // Alt marka
        Text(g, "viprandevusistemi.com.tr", 0, 40, Gold2, 540, 1500, alpha: P(u, 0.85, 0.45), glow: 0.4);
        Text(g, "VİP RANDEVU SİSTEMİ", 1, 28, Gray, 540, 1560, alpha: P(u, 0.95, 0.45));
    }

    // ---------------- KARE ----------------
    static readonly double[] Cuts = { 3.20, 9.80, 12.60, 17.60 };

    public static void DrawFrame(Graphics g, double t)
    {
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.CompositingQuality = CompositingQuality.HighQuality;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        g.TextRenderingHint = TextRenderingHint.AntiAlias;

        double beat = (t * 2) % 1.0;
        double pulse = (t >= 3.20 ? 0.9 : 0.5) * Math.Exp(-beat * 5);
        DrawBg(g, t, pulse);

        double sh = 0;
        if (t < 0.35) sh = 20 * Math.Exp(-t * 14);
        if (t >= 3.20 && t < 3.60) sh = 24 * Math.Exp(-(t - 3.20) * 12);
        if (t >= 17.60 && t < 18.00) sh = 22 * Math.Exp(-(t - 17.60) * 12);
        float shx = (float)(sh * Math.Sin(t * 95)), shy = (float)(sh * Math.Cos(t * 81));

        double lastCut = -10;
        foreach (double c in Cuts) if (t >= c) lastCut = c;
        float pz = lastCut < 0 ? 1f : (float)(1 + 0.055 * (1 - EOC(P(t, lastCut, 0.25))));

        var st = g.Save();
        g.TranslateTransform(540 + shx, 960 + shy);
        g.ScaleTransform(pz, pz);
        g.TranslateTransform(-540, -960);

        if (t < 3.20)
        {
            Scene1(g, t);
        }
        else if (t < 9.80)
        {
            HeaderBrand(g, P(t, 3.20, 0.28));
            Scene2(g, t - 3.20);
        }
        else if (t < 12.60)
        {
            HeaderBrand(g, 1.0);
            Scene3A(g, t - 9.80);
        }
        else if (t < 17.60)
        {
            HeaderBrand(g, 1.0);
            Scene3B(g, t - 12.60);
        }
        else
        {
            Scene4(g, t - 17.60);
        }

        g.Restore(st);

        // Geçiş flaşları
        double[] ft = { 3.20, 9.80, 12.60, 17.60 };
        double[] fs = { 0.85, 0.25, 0.25, 0.70 };
        for (int i = 0; i < ft.Length; i++)
        {
            double d = t - ft[i];
            if (d >= 0 && d < 0.42)
            {
                Color fc = (i == 0 || i == 3) ? Gold2 : White;
                using (var b = new SolidBrush(A(fc, fs[i] * Math.Exp(-d * 11))))
                    g.FillRectangle(b, 0, 0, W, H);
            }
        }

        // Alt okunabilirlik karartması (Instagram UI safe area)
        using (var lg = new LinearGradientBrush(new PointF(0, 1700), new PointF(0, 1921), Color.FromArgb(0, 0, 0, 0), Color.FromArgb(145, 0, 0, 0)))
            g.FillRectangle(lg, 0, 1700, W, 220);
    }

    // ---------------- SES ----------------
    const int SR = 44100;
    static float[] L, R;
    static Random rnd;
    static double Nz() { return rnd.NextDouble() * 2 - 1; }
    static void Add(int i, double vl, double vr) { if (i >= 0 && i < L.Length) { L[i] += (float)vl; R[i] += (float)vr; } }
    static double Duck(double t) { return t < 3.20 ? 1 : 1 - 0.48 * Math.Exp(-(((t - 3.20) % 0.5)) * 9); }

    static void Kick(double t0, double amp)
    {
        int s = (int)(t0 * SR), len = (int)(0.42 * SR); double ph = 0;
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR;
            double f = 46 + 115 * Math.Exp(-tt * 28);
            ph += 2 * Math.PI * f / SR;
            double v = Math.Sin(ph) * Math.Exp(-tt * 7.5) * amp;
            if (tt < 0.004) v += Nz() * amp * 0.25 * (1 - tt / 0.004);
            Add(s + k, v, v);
        }
    }
    static void Clap(double t0, double amp)
    {
        int s = (int)(t0 * SR), len = (int)(0.26 * SR); double prev = 0, lp = 0;
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR;
            double nz = Nz(); double hp = nz - prev; prev = nz; lp += 0.5 * (hp - lp);
            double env = tt < 0.03 ? Math.Exp(-(tt % 0.01) * 240) : Math.Exp(-(tt - 0.03) * 18);
            double v = lp * env * amp * 0.6;
            Add(s + k, v * 0.9, v * 1.1);
        }
    }
    static void Hat(double t0, double amp, double pan)
    {
        int s = (int)(t0 * SR), len = (int)(0.065 * SR); double prev = 0;
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR; double nz = Nz(); double hp = nz - prev; prev = nz;
            double v = hp * Math.Exp(-tt * 72) * amp * 0.5;
            Add(s + k, v * (1 - pan), v * (1 + pan));
        }
    }
    static void Tone(double t0, double dur, double freq, double amp, double decay, double attack, double pan = 0, bool duck = false, double detune = 0)
    {
        int s = (int)(t0 * SR), len = (int)(dur * SR);
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR;
            double env = Math.Min(1, tt / attack) * Math.Exp(-tt * decay) * Math.Min(1, (dur - tt) / 0.02);
            double d = duck ? Duck(t0 + tt) : 1;
            double vl = Math.Sin(2 * Math.PI * freq * (1 - detune) * tt) * amp * env * d;
            double vr = Math.Sin(2 * Math.PI * freq * (1 + detune) * tt) * amp * env * d;
            Add(s + k, vl * (1 - pan), vr * (1 + pan));
        }
    }
    static void Bass(double t0, double dur, double freq, double amp)
    {
        int s = (int)(t0 * SR), len = (int)(dur * SR);
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR;
            double env = Math.Min(1, tt / 0.006) * Math.Exp(-tt * 3.2) * Math.Min(1, (dur - tt) / 0.03);
            double v = 0;
            for (int h = 1; h <= 5; h++) v += Math.Sin(2 * Math.PI * freq * h * tt) / (h * 1.3);
            v *= amp * env * Duck(t0 + tt);
            Add(s + k, v, v);
        }
    }
    static void Riser(double t0, double dur, double amp)
    {
        int s = (int)(t0 * SR), len = (int)(dur * SR); double lp = 0, ph = 0;
        for (int k = 0; k < len; k++)
        {
            double x = (double)k / len;
            double a = 0.015 + 0.45 * x * x;
            lp += a * (Nz() - lp);
            ph += 2 * Math.PI * (240 + 1350 * x * x) / SR;
            double v = (lp * 0.85 + Math.Sin(ph) * 0.22) * amp * x * x;
            Add(s + k, v, v);
        }
    }
    static void Whoosh(double t0, double dur, double amp)
    {
        int s = (int)(t0 * SR), len = (int)(dur * SR); double lp = 0;
        for (int k = 0; k < len; k++)
        {
            double x = (double)k / len;
            double a = 0.04 + 0.35 * Math.Sin(Math.PI * x);
            lp += a * (Nz() - lp);
            double v = lp * Math.Sin(Math.PI * x) * amp;
            Add(s + k, v * (1.2 - x), v * (0.2 + x));
        }
    }
    static void Impact(double t0, double amp)
    {
        Kick(t0, amp);
        Tone(t0, 1.3, 44, amp * 0.78, 2.3, 0.005);
        int s = (int)(t0 * SR), len = (int)(1.8 * SR); double prev = 0;
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR; double nz = Nz(); double hp = nz - prev; prev = nz;
            double v = hp * Math.Exp(-tt * 3.4) * amp * 0.16;
            Add(s + k, v * (1 + 0.3 * Nz()), v * (1 + 0.3 * Nz()));
        }
    }
    static void Pop(double t0, double amp)
    {
        int s = (int)(t0 * SR), len = (int)(0.09 * SR); double ph = 0;
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR;
            ph += 2 * Math.PI * (380 + 920 * tt / 0.09) / SR;
            double v = Math.Sin(ph) * Math.Exp(-tt * 38) * amp;
            Add(s + k, v, v);
        }
    }
    static void Click(double t0, double amp)
    {
        int s = (int)(t0 * SR), len = (int)(0.03 * SR);
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR;
            double v = (Nz() * 0.5 + Math.Sin(2 * Math.PI * 2400 * tt)) * Math.Exp(-tt * 180) * amp;
            Add(s + k, v, v);
        }
    }
    static void Ding(double t0, double amp)
    {
        Tone(t0, 1.2, 1318.5, amp, 3.6, 0.003, 0, false, 0.002);
        Tone(t0, 1.2, 1975.5, amp * 0.6, 4.6, 0.003, 0, false, 0.002);
        Tone(t0 + 0.09, 1.0, 2637, amp * 0.35, 5.2, 0.003);
    }
    static void KaChing(double t0, double amp)
    {
        Click(t0, amp); Click(t0 + 0.06, amp * 0.8);
        Tone(t0 + 0.09, 1.1, 2093, amp * 0.68, 3.3, 0.002, -0.2);
        Tone(t0 + 0.09, 1.1, 2637, amp * 0.5, 3.8, 0.002, 0.2);
        Tone(t0 + 0.09, 1.1, 3136, amp * 0.4, 4.2, 0.002);
    }

    public static void MakeAudio(string path)
    {
        int n = (int)(SR * DUR);
        L = new float[n]; R = new float[n]; rnd = new Random(23);

        // --- 0 - 3.20 sn: Gerilimli Kanca
        foreach (double f in new double[] { 110, 130.81, 164.81 })
            Tone(0, 3.0, f, 0.036, 0.08, 0.2, 0, false, 0.003);
        for (double b = 0; b < 2.6; b += 0.5) Kick(b, 0.45);
        for (double b = 0.25; b < 2.6; b += 0.5) Hat(b, 0.10, 0.25);
        for (double b = 0; b < 2.6; b += 0.25) Bass(b, 0.22, 55, 0.10);
        Kick(0.02, 0.85); Clap(0.02, 0.42);
        Riser(2.55, 0.65, 0.52);

        // --- 3.20 - 22.0 sn: Lüks VIP Groove
        Impact(3.20, 0.96);
        double[][] chords = {
            new double[] { 220, 261.63, 329.63 },
            new double[] { 174.61, 220, 261.63 },
            new double[] { 261.63, 329.63, 392 },
            new double[] { 196, 246.94, 293.66 }
        };
        double[] roots = { 55, 43.65, 65.41, 49.0 };
        int[] bassPat = { 1, 1, 2, 1, 1, 2, 1, 2 };
        int[] arp = { 0, 1, 2, 1, 0, 2, 1, 2 };

        double end = 21.70;
        for (double bar = 3.20; bar < end; bar += 2.0)
        {
            int ci = (int)Math.Round((bar - 3.20) / 2.0) % 4;
            foreach (double f in chords[ci]) Tone(bar, 2.0, f, 0.030, 0.22, 0.2, 0, true, 0.004);
            for (int e = 0; e < 8; e++)
            {
                double tt = bar + e * 0.25;
                if (tt >= end) break;
                Bass(tt, 0.23, roots[ci] * bassPat[e], 0.14);
                Tone(tt, 0.24, chords[ci][arp[e]] * 2, 0.038, 11, 0.002, e % 2 == 0 ? -0.35 : 0.35);
            }
        }
        for (double b = 3.20; b < end; b += 0.5) Kick(b, b == 3.20 ? 0 : 0.72);
        for (double b = 3.70; b < end; b += 1.0) Clap(b, 0.32);
        for (double b = 3.45; b < end; b += 0.5) Hat(b, 0.11, 0.25);
        for (double b = 3.325; b < end; b += 0.25) Hat(b, 0.05, -0.25);

        // UI & Sahne efektleri
        Click(4.55, 0.42);   // Berber seçimi
        Click(5.85, 0.42);   // Saat 16:00 seçimi
        Ding(6.85, 0.26);    // Randevu Onaylandı!
        Whoosh(9.65, 0.30, 0.28);
        Pop(10.15, 0.34);    // WhatsApp mesajı
        Pop(10.95, 0.30);    // Müşteri cevabı
        Whoosh(12.45, 0.30, 0.28);
        KaChing(15.20, 0.34); // Kasa toplamı
        Impact(17.60, 0.85);  // Kapanış CTA
        Ding(18.25, 0.20);

        // Master + normalize
        double peak = 0;
        for (int i = 0; i < n; i++)
        {
            double tt = (double)i / SR;
            double fade = tt > 21.35 ? Math.Max(0, (DUR - tt) / 0.65) : 1;
            double fin = tt < 0.02 ? tt / 0.02 : 1;
            L[i] = (float)(Math.Tanh(L[i] * 1.3) * fade * fin);
            R[i] = (float)(Math.Tanh(R[i] * 1.3) * fade * fin);
            peak = Math.Max(peak, Math.Max(Math.Abs(L[i]), Math.Abs(R[i])));
        }
        double norm = peak > 0 ? 0.92 / peak : 1;
        using (var fs = new FileStream(path, FileMode.Create))
        using (var bw = new BinaryWriter(fs))
        {
            int dataLen = n * 4;
            bw.Write(new[] { 'R', 'I', 'F', 'F' }); bw.Write(36 + dataLen);
            bw.Write(new[] { 'W', 'A', 'V', 'E' }); bw.Write(new[] { 'f', 'm', 't', ' ' });
            bw.Write(16); bw.Write((short)1); bw.Write((short)2); bw.Write(SR); bw.Write(SR * 4); bw.Write((short)4); bw.Write((short)16);
            bw.Write(new[] { 'd', 'a', 't', 'a' }); bw.Write(dataLen);
            for (int i = 0; i < n; i++)
            {
                bw.Write((short)Math.Max(-32767, Math.Min(32767, L[i] * norm * 32767)));
                bw.Write((short)Math.Max(-32767, Math.Min(32767, R[i] * norm * 32767)));
            }
        }
    }

    // ---------------- ÇIKTI ----------------
    public static void Preview(string dir, string times)
    {
        InitParticles();
        Directory.CreateDirectory(dir);
        foreach (string ts in times.Split(','))
        {
            double t = double.Parse(ts, CultureInfo.InvariantCulture);
            using (var bmp = new Bitmap(W, H, PixelFormat.Format32bppArgb))
            {
                using (var g = Graphics.FromImage(bmp)) DrawFrame(g, t);
                bmp.Save(Path.Combine(dir, "preview_" + ts.Replace('.', '_') + ".png"), ImageFormat.Png);
            }
        }
    }

    public static void Render(string ffmpeg, string wav, string outPath)
    {
        InitParticles();
        string args = string.Format(CultureInfo.InvariantCulture,
            "-y -loglevel error -f rawvideo -pix_fmt bgra -s {0}x{1} -r {2} -i - -i \"{3}\" -c:v h264_mf -b:v 14M -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart \"{4}\"",
            W, H, FPS, wav, outPath);
        var psi = new ProcessStartInfo(ffmpeg, args);
        psi.UseShellExecute = false; psi.RedirectStandardInput = true; psi.CreateNoWindow = true;
        var p = Process.Start(psi);
        var stdin = p.StandardInput.BaseStream;
        byte[] buf = new byte[W * H * 4];
        int total = (int)(DUR * FPS);
        using (var bmp = new Bitmap(W, H, PixelFormat.Format32bppArgb))
        {
            for (int f = 0; f < total; f++)
            {
                double t = (double)f / FPS;
                using (var g = Graphics.FromImage(bmp)) DrawFrame(g, t);
                var bd = bmp.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
                Marshal.Copy(bd.Scan0, buf, 0, buf.Length);
                bmp.UnlockBits(bd);
                stdin.Write(buf, 0, buf.Length);
                if (f % 60 == 0) Console.WriteLine("  kare " + f + " / " + total);
            }
        }
        stdin.Flush(); stdin.Close();
        p.WaitForExit();
        if (p.ExitCode != 0) throw new Exception("ffmpeg hata kodu: " + p.ExitCode);
    }
}
