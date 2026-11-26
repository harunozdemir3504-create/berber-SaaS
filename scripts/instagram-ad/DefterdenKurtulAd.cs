// VIP Randevu - Instagram Reels Reklam Videosu Renderer (Defterden Kurtul / Tek Çözüm)
// 1080x1920 (9:16), 30 fps, 14 sn, sentezlenmiş müzik + efektler
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;

public static class DefterdenKurtulAd
{
    public const int W = 1080, H = 1920, FPS = 30;
    public const double DUR = 19.0;

    static readonly Color Gold = Color.FromArgb(245, 158, 11);
    static readonly Color Gold2 = Color.FromArgb(253, 214, 99);
    static readonly Color GoldDark = Color.FromArgb(190, 105, 0);
    static readonly Color Green = Color.FromArgb(16, 185, 129);
    static readonly Color WaGreen = Color.FromArgb(37, 211, 102);
    static readonly Color Red = Color.FromArgb(239, 68, 68);
    static readonly Color RedDark = Color.FromArgb(165, 22, 22);
    static readonly Color Blue = Color.FromArgb(59, 130, 246);
    static readonly Color White = Color.FromArgb(255, 255, 255);
    static readonly Color Gray = Color.FromArgb(175, 175, 192);
    static readonly Color Bg = Color.FromArgb(7, 7, 12);
    static readonly Color Card = Color.FromArgb(20, 21, 30);
    static readonly Color Paper = Color.FromArgb(244, 236, 218);
    static readonly Color PaperLine = Color.FromArgb(182, 198, 218);
    static readonly Color Ink = Color.FromArgb(34, 42, 68);

    static readonly FontFamily FBlack = new FontFamily("Segoe UI Black");
    static readonly FontFamily FUi = new FontFamily("Segoe UI");
    static readonly FontFamily FSemi = new FontFamily("Segoe UI Semibold");
    static readonly FontFamily FHand = GetHandFont();
    static readonly CultureInfo TR = CultureInfo.GetCultureInfo("tr-TR");

    static FontFamily GetHandFont()
    {
        foreach (string name in new[] { "Segoe Print", "Comic Sans MS", "Segoe Script", "Segoe UI" })
        {
            try { return new FontFamily(name); } catch { }
        }
        return new FontFamily("Segoe UI");
    }

    // ---------------- yardımcılar ----------------
    static double Cl(double x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }
    static double P(double t, double s, double d) { return Cl((t - s) / d); }
    static double EOC(double x) { x = Cl(x); return 1 - Math.Pow(1 - x, 3); }
    static double EOB(double x) { x = Cl(x); double c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.Pow(x - 1, 3) + c1 * Math.Pow(x - 1, 2); }
    static double EIO(double x) { x = Cl(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.Pow(-2 * x + 2, 3) / 2; }
    static Color A(Color c, double a) { return Color.FromArgb((int)(Cl(a) * 255), c.R, c.G, c.B); }
    static Color Lerp(Color a, Color b, double k)
    {
        k = Cl(k);
        return Color.FromArgb(255, (int)(a.R + (b.R - a.R) * k), (int)(a.G + (b.G - a.G) * k), (int)(a.B + (b.B - a.B) * k));
    }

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
            case 4: ff = FHand; st = FontStyle.Bold; break;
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
            using (var penGlow = new Pen(A(Red, 0.35 * alpha), r * 0.35f))
            {
                penGlow.LineJoin = LineJoin.Round;
                g.DrawPath(penGlow, gp);
            }
            using (var b = new LinearGradientBrush(new PointF(0, -r), new PointF(0, r), A(Red, alpha), A(RedDark, alpha)))
                g.FillPath(b, gp);
            using (var pen = new Pen(A(White, 0.92 * alpha), Math.Max(3f, r * 0.11f)))
            {
                pen.LineJoin = LineJoin.Round;
                g.DrawPath(pen, gp);
            }
        }
        using (var pen = new Pen(A(White, alpha), Math.Max(4f, r * 0.18f)))
        {
            pen.StartCap = pen.EndCap = LineCap.Round;
            g.DrawLine(pen, 0, -r * 0.36f, 0, r * 0.16f);
        }
        Circle(g, A(White, alpha), 0, r * 0.44f, Math.Max(3f, r * 0.105f));
        g.Restore(st);
    }

    static void IconChat(Graphics g, float cx, float cy, float r, Color c, Color inner)
    {
        Circle(g, c, cx, cy, r);
        using (var b = new SolidBrush(c))
            g.FillPolygon(b, new[] { new PointF(cx - r * 0.75f, cy + r * 0.45f), new PointF(cx - r * 1.05f, cy + r * 1.1f), new PointF(cx - r * 0.1f, cy + r * 0.92f) });
        Check(g, cx, cy, r * 0.95f, inner, 1, r * 0.22f);
    }

    static void Phone(Graphics g, float cx, float cy, float w, float h, float angle, Action<Graphics> screen)
    {
        var st = g.Save();
        g.TranslateTransform(cx, cy);
        g.RotateTransform(angle);
        FillRR(g, Color.FromArgb(130, 0, 0, 0), -w / 2 + 16, -h / 2 + 30, w, h, 64);
        using (var lg = new LinearGradientBrush(new PointF(-w / 2, -h / 2), new PointF(w / 2, h / 2), Gold2, Color.FromArgb(110, 62, 8)))
            FillRR(g, lg, -w / 2 - 7, -h / 2 - 7, w + 14, h + 14, 70);
        FillRR(g, Color.FromArgb(12, 12, 18), -w / 2, -h / 2, w, h, 64);
        using (var sp = RR(-w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 52))
        {
            using (var lg = new LinearGradientBrush(new PointF(0, -h / 2), new PointF(0, h / 2), Color.FromArgb(28, 29, 42), Color.FromArgb(11, 12, 18)))
                g.FillPath(lg, sp);
            var st2 = g.Save();
            g.SetClip(sp, CombineMode.Intersect);
            if (screen != null) screen(g);
            g.Restore(st2);
        }
        FillRR(g, Color.Black, -58, -h / 2 + 24, 116, 28, 14);
        g.Restore(st);
    }

    static void ScribbleLine(Graphics g, float x1, float y1, float x2, float y2, Color c, float pw, double prog = 1.0)
    {
        if (prog <= 0.01) return;
        float ex = x1 + (x2 - x1) * (float)Cl(prog);
        float ey = y1 + (y2 - y1) * (float)Cl(prog);
        using (var pen = new Pen(c, pw))
        {
            pen.StartCap = pen.EndCap = LineCap.Round;
            g.DrawLine(pen, x1, y1, ex, ey);
        }
    }

    static void RedX(Graphics g, float cx, float cy, float r, Color c, float pw, double prog)
    {
        if (prog <= 0) return;
        double p1 = Cl(prog / 0.5), p2 = Cl((prog - 0.5) / 0.5);
        ScribbleLine(g, cx - r, cy - r * 0.7f, cx + r, cy + r * 0.7f, c, pw, p1);
        if (p2 > 0) ScribbleLine(g, cx + r, cy - r * 0.7f, cx - r, cy + r * 0.7f, c, pw, p2);
    }

    // ---------------- arka plan ----------------
    static float[] px, py, psz, pspd, pph;
    static void InitParticles()
    {
        var rnd = new Random(19);
        int n = 55;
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
        double warm = P(t, 7.85, 0.55); // kırmızı kaostan lüks altın-zümrüte geçiş
        Color orbA = Lerp(Color.FromArgb(215, 32, 32), Gold, warm);
        Color orbB = Lerp(Color.FromArgb(135, 18, 38), Green, warm);
        Orb(g, W * 0.20f + (float)(Math.Sin(t * 0.9) * 120), H * 0.25f + (float)(Math.Cos(t * 0.7) * 90), 780, orbA, 0.30 + 0.14 * pulse);
        Orb(g, W * 0.82f + (float)(Math.Cos(t * 0.8) * 110), H * 0.75f + (float)(Math.Sin(t * 0.9) * 110), 820, orbB, 0.26 + 0.10 * pulse);

        for (int i = 0; i < px.Length; i++)
        {
            float x = px[i] * W + (float)Math.Sin(t * pspd[i] + pph[i]) * 26;
            float y = (float)(((py[i] * H - t * pspd[i] * 95) % H + H) % H);
            double a = 0.12 + 0.28 * (0.5 + 0.5 * Math.Sin(t * 2.8 * pspd[i] + pph[i]));
            Circle(g, A(Lerp(Color.FromArgb(255, 100, 100), Gold2, warm), a), x, y, psz[i] * 0.6f);
        }
    }

    static void HeaderBrand(Graphics g, double alpha)
    {
        if (alpha <= 0.01) return;
        FillRR(g, A(Color.FromArgb(24, 24, 34), 0.88 * alpha), 245, 76, 590, 84, 42);
        StrokeRR(g, A(Gold, 0.55 * alpha), 2.5f, 245, 76, 590, 84, 42);
        Crown(g, 315, 118, 0.125f, 0, alpha);
        Text(g, "VİP RANDEVU SİSTEMİ", 0, 38, Gold2, 360, 119, align: 0, alpha: alpha, maxW: 450);
    }

    static void CaptionBox(Graphics g, string[] lines, Color accent, double enter, double alpha, float centerY = 1485)
    {
        if (alpha <= 0.01) return;
        float sc = (float)(0.92 + 0.08 * EOB(enter));
        float dy = (float)((1 - EOC(enter)) * 55);
        float boxH = lines.Length == 2 ? 200 : 250;
        var st = g.Save();
        g.TranslateTransform(540, centerY + dy);
        g.ScaleTransform(sc, sc);
        FillRR(g, A(Color.FromArgb(10, 11, 18), 0.90 * alpha), -485, -boxH / 2, 970, boxH, 34);
        StrokeRR(g, A(accent, 0.72 * alpha), 3.5f, -485, -boxH / 2, 970, boxH, 34);
        FillRR(g, A(accent, alpha), -485, -boxH / 2 + 26, 10, boxH - 52, 5);

        float lh = lines.Length == 2 ? 64 : 58;
        float startY = -((lines.Length - 1) * lh) / 2f;
        for (int i = 0; i < lines.Length; i++)
        {
            Text(g, lines[i], 0, lines.Length == 2 ? 48 : 44, White, 0, startY + i * lh, align: 1, alpha: alpha, maxW: 900);
        }
        g.Restore(st);
    }

    // ---------------- 1. SAHNE (0 - 5 sn): KARALANMIŞ DEFTER + SORUN YAĞMURU ----------------
    static void DrawMessyNotebook(Graphics g, double t, int beatIdx, double beatU)
    {
        // Defter 7.80 - 8.15 sn arası yana savrulup parçalanır
        double exitP = P(t, 7.80, 0.35);
        float exitX = (float)(EIO(exitP) * -1250);
        float exitRot = (float)(EIO(exitP) * -28);

        float cx = 540 + exitX;
        float cy = 760;
        float tilt = -3.2f + (float)(Math.Sin(beatIdx * 1.9) * 2.2) + exitRot;
        float zoom = 1.0f + (beatIdx == 1 ? 0.06f : (beatIdx == 2 ? 0.04f : (beatIdx == 3 ? 0.07f : 0f)));
        zoom *= (float)(0.93 + 0.07 * EOC(P(beatU, 0, 0.22)));

        var st = g.Save();
        g.TranslateTransform(cx, cy);
        g.RotateTransform(tilt);
        g.ScaleTransform(zoom, zoom);

        float nbW = 790, nbH = 820;
        float x0 = -nbW / 2, y0 = -nbH / 2;

        // Gölge + arka sayfa katmanı
        FillRR(g, Color.FromArgb(145, 0, 0, 0), x0 + 22, y0 + 28, nbW, nbH, 24);
        FillRR(g, Color.FromArgb(205, 194, 174), x0 + 12, y0 + 10, nbW, nbH, 22);
        // Ana sayfa
        FillRR(g, Paper, x0, y0, nbW, nbH, 22);
        StrokeRR(g, Color.FromArgb(170, 156, 134), 3, x0, y0, nbW, nbH, 22);

        // Sol kırmızı kenar çizgisi
        using (var pen = new Pen(Color.FromArgb(135, 220, 75, 75), 3))
            g.DrawLine(pen, x0 + 95, y0 + 14, x0 + 95, y0 + nbH - 14);

        // Defter yatay çizgileri
        using (var pen = new Pen(PaperLine, 2))
        {
            for (float ly = y0 + 115; ly < y0 + nbH - 30; ly += 74)
                g.DrawLine(pen, x0 + 20, ly, x0 + nbW - 20, ly);
        }

        // Üst spiral teller
        for (int i = 0; i < 11; i++)
        {
            float sx = x0 + 55 + i * 68;
            Circle(g, Color.FromArgb(45, 45, 55), sx, y0 + 22, 13);
            using (var pen = new Pen(Color.FromArgb(95, 98, 110), 8))
            {
                pen.StartCap = pen.EndCap = LineCap.Round;
                g.DrawArc(pen, sx - 12, y0 - 28, 24, 52, 160, 220);
            }
        }

        // Defter başlığı
        Text(g, "RANDEVU DEFTERİ - CUMA", 4, 34, Ink, x0 + 115, y0 + 78, align: 0);
        ScribbleLine(g, x0 + 545, y0 + 78, x0 + 730, y0 + 76, Red, 5, 1);

        // Karmaşık, karalanmış satırlar
        string[] times = { "11:00", "12:30", "14:00", "14:00", "15:30", "16:30", "17:30", "KASA:" };
        string[] rows = {
            "Ahmet B. (İPTAL??)",
            "Kemal - 13:00'e alındı?",
            "Murat K.  Saç+Sakal",
            "Emre S.   AYNI SAAT!!",
            "Burak D.  (GELMEDİ!)",
            "Selim T.  (GELMEDİ!)",
            "Oğuz ??   Tel yok",
            "450+350-?? = ??? ₺"
        };

        for (int i = 0; i < rows.Length; i++)
        {
            float ry = y0 + 150 + i * 74;
            bool isConflict = (i == 2 || i == 3);
            bool isNoShow = (i == 4 || i == 5);
            bool isCash = (i == 7);

            // Aktif soruna göre satır vurgulama
            if (beatIdx == 1 && isConflict)
                FillRR(g, A(Red, 0.24 + 0.12 * Math.Sin(beatU * 22)), x0 + 26, ry - 32, nbW - 52, 66, 12);
            if (beatIdx == 2 && isNoShow)
                FillRR(g, A(Red, 0.24 + 0.12 * Math.Sin(beatU * 22)), x0 + 26, ry - 32, nbW - 52, 66, 12);
            if (beatIdx == 3 && isCash)
                FillRR(g, A(Red, 0.28 + 0.14 * Math.Sin(beatU * 22)), x0 + 26, ry - 32, nbW - 52, 72, 12);

            Color tc = isConflict && beatIdx >= 1 ? RedDark : (isCash ? RedDark : Ink);
            Text(g, times[i], 4, 28, tc, x0 + 112, ry, align: 0, maxW: 115);
            Text(g, rows[i], 4, 29, tc, x0 + 235, ry, align: 0, maxW: 515);

            // Üzeri karalanmış çizgiler
            if (i == 0 || i == 1)
            {
                double sp = beatIdx == 0 ? P(beatU, 0.15 + i * 0.2, 0.35) : 1.0;
                ScribbleLine(g, x0 + 225, ry - 6, x0 + 690, ry + 8, Color.FromArgb(200, 185, 30, 30), 6, sp);
                ScribbleLine(g, x0 + 235, ry + 10, x0 + 675, ry - 8, Color.FromArgb(180, 34, 42, 68), 4.5f, sp);
            }
            if (i == 6)
            {
                ScribbleLine(g, x0 + 230, ry, x0 + 610, ry - 4, Color.FromArgb(170, 185, 30, 30), 5, 1.0);
            }
        }

        // Defter üzerinde karalama zig-zag (Beat 0'da canlanır)
        double zigP = beatIdx == 0 ? P(beatU, 0.25, 0.45) : 1.0;
        if (zigP > 0)
        {
            PointF[] zig = {
                new PointF(x0 + 520, y0 + 135), new PointF(x0 + 735, y0 + 165),
                new PointF(x0 + 540, y0 + 195), new PointF(x0 + 740, y0 + 225),
                new PointF(x0 + 560, y0 + 250)
            };
            using (var pen = new Pen(A(Red, 0.72 * zigP), 7))
            {
                pen.LineJoin = LineJoin.Round; pen.StartCap = pen.EndCap = LineCap.Round;
                g.DrawLines(pen, zig);
            }
        }

        // Beat 1: Çift 14:00 kırmızı çakışma halkası ve damga
        if (beatIdx >= 1)
        {
            double cp = beatIdx == 1 ? P(beatU, 0.08, 0.25) : 1.0;
            using (var pen = new Pen(A(Red, 0.92 * cp), 7))
                g.DrawEllipse(pen, x0 + 96, y0 + 258, 140, 148);
            var st2 = g.Save();
            float ss = beatIdx == 1 ? (float)(1 + 0.9 * (1 - EOC(P(beatU, 0.12, 0.22)))) : 1f;
            g.TranslateTransform(x0 + 565, y0 + 332);
            g.RotateTransform(-9);
            g.ScaleTransform(ss, ss);
            FillRR(g, A(Red, 0.95 * cp), -155, -42, 310, 84, 16);
            StrokeRR(g, A(White, 0.9 * cp), 4, -155, -42, 310, 84, 16);
            Text(g, "SAAT ÇAKIŞTI!", 0, 36, White, 0, 0, alpha: cp, maxW: 280);
            g.Restore(st2);
        }

        // Beat 2: GELMEDİ! büyük damga ve çarpılar
        if (beatIdx >= 2)
        {
            double np = beatIdx == 2 ? P(beatU, 0.08, 0.25) : 1.0;
            RedX(g, x0 + 685, y0 + 448, 34, Red, 10, np);
            RedX(g, x0 + 685, y0 + 522, 34, Red, 10, np);
            var st3 = g.Save();
            float ss = beatIdx == 2 ? (float)(1 + 1.1 * (1 - EOC(P(beatU, 0.10, 0.22)))) : 1f;
            g.TranslateTransform(x0 + 410, y0 + 485);
            g.RotateTransform(7);
            g.ScaleTransform(ss, ss);
            FillRR(g, A(Red, 0.96 * np), -190, -48, 380, 96, 18);
            StrokeRR(g, A(White, 0.92 * np), 4, -190, -48, 380, 96, 18);
            Text(g, "KOLTUK BOŞ!", 0, 44, White, 0, 0, alpha: np, maxW: 340);
            g.Restore(st3);
        }

        // Beat 3: KASA KAYIP! kırmızı soru işaretleri
        if (beatIdx >= 3)
        {
            double kp = P(beatU, 0.06, 0.25);
            var st4 = g.Save();
            float ss = (float)(1 + 1.0 * (1 - EOC(P(beatU, 0.08, 0.22))));
            g.TranslateTransform(x0 + 555, y0 + 662);
            g.RotateTransform(-6);
            g.ScaleTransform(ss, ss);
            FillRR(g, A(RedDark, 0.96 * kp), -170, -46, 340, 92, 18);
            StrokeRR(g, A(Gold2, 0.95 * kp), 4, -170, -46, 340, 92, 18);
            Text(g, "KASA KAYIP? ₺", 0, 38, White, 0, 0, alpha: kp, maxW: 310);
            g.Restore(st4);
        }

        g.Restore(st);
    }

    static void Scene1(Graphics g, double t)
    {
        // 4 sorun vuruşu (seslendirme ile senkron) + 7.85-8.15 geçiş
        int beatIdx;
        double beatU;
        if (t < 1.80) { beatIdx = 0; beatU = t; }
        else if (t < 3.95) { beatIdx = 1; beatU = t - 1.80; }
        else if (t < 6.00) { beatIdx = 2; beatU = t - 3.95; }
        else { beatIdx = 3; beatU = t - 6.00; }

        double exitAlpha = 1 - P(t, 7.85, 0.28);

        // Üst kırmızı uyarı şeridi
        float topPulse = (float)(1 + 0.04 * Math.Sin(t * 24));
        var stTop = g.Save();
        g.TranslateTransform(540, 148);
        g.ScaleTransform(topPulse, topPulse);
        FillRR(g, A(Red, 0.92 * exitAlpha), -330, -42, 660, 84, 42);
        StrokeRR(g, A(White, 0.65 * exitAlpha), 3, -330, -42, 660, 84, 42);
        IconWarning(g, -268, 0, 26, exitAlpha);
        Text(g, "SORUN #" + (beatIdx + 1) + " / 4", 0, 42, White, 24, 2, align: 1, alpha: exitAlpha);
        g.Restore(stTop);

        // Defter görseli
        DrawMessyNotebook(g, t, beatIdx, beatU);

        // Çevrede hızlı patlayan kırmızı uyarı ikonları
        float wPop = (float)EOB(P(beatU, 0.0, 0.24));
        float wob = (float)(Math.Sin(beatU * 26) * 8);
        IconWarning(g, 148, 365, 58 * wPop, 0.95 * exitAlpha, -12 + wob);
        IconWarning(g, 932, 420, 48 * wPop, 0.92 * exitAlpha, 14 - wob);
        IconWarning(g, 922, 1085, 62 * wPop, 0.95 * exitAlpha, -8 + wob * 0.8f);
        IconWarning(g, 152, 1060, 44 * wPop, 0.88 * exitAlpha, 10 - wob * 0.8f);

        // 4 Sorun Metni (tam kullanıcı metni)
        string[][] qLines = {
            new[] { "Hâlâ randevuları", "deftere elle mi yazıyorsun?" },
            new[] { "Saatler mi karıştı,", "iki müşteri aynı saate mi geldi?" },
            new[] { "Randevu alıp gelmeyen yüzünden", "koltuğun mu boş kaldı?" },
            new[] { "Gün sonu kasa takibi", "defterde mi kayboluyor?" }
        };

        CaptionBox(g, qLines[beatIdx], Red, P(beatU, 0.0, 0.25), exitAlpha, 1465);

        // 7.80 - 8.15 sn arası altın geçiş çizgisi
        double sw = P(t, 7.80, 0.35);
        if (sw > 0)
        {
            float sx = (float)(-300 + EIO(sw) * 1680);
            using (var b = new LinearGradientBrush(new PointF(sx - 180, 0), new PointF(sx + 180, 0), Color.FromArgb(0, Gold2), Color.FromArgb(220, Gold2)))
                g.FillRectangle(b, sx - 180, 0, 360, H);
        }
    }

    // ---------------- 2. SAHNE (5 - 14 sn): VİP RANDEVU SİSTEMİ TEK ÇÖZÜM ----------------

    // 8.15 - 11.45 sn : Müşteri ekranı + linkten randevu + 0 saat çakışması
    static void Scene2A(Graphics g, double u)
    {
        double enter = P(u, 0, 0.38);
        double exit = 1 - P(u, 3.05, 0.25);

        Text(g, "TEK ÇÖZÜM: VİP RANDEVU", 0, 56, Gold2, 540, 232, scale: EOB(P(u, 0.0, 0.32)), alpha: enter * exit, maxW: 940, glow: 0.7);

        // Üst link çubuğu
        float linkY = 326 + (float)((1 - EOC(enter)) * 40);
        FillRR(g, A(Card, 0.95 * exit), 120, linkY - 38, 840, 76, 38);
        StrokeRR(g, A(Green, 0.75 * exit), 2.5f, 120, linkY - 38, 840, 76, 38);
        Circle(g, A(Green, exit), 165, linkY, 13);
        Text(g, "viprandevusistemi.com.tr/salonun", 1, 32, White, 200, linkY, align: 0, alpha: exit, maxW: 720);

        // Sol/Orta: Müşteri Ekranı (Telefon)
        float pcy = 855 + (float)((1 - EOC(P(u, 0.05, 0.45))) * 320);
        string[] slots = { "10:00", "11:00", "12:30", "13:30", "14:30", "15:30" };
        bool[] booked = { true, false, true, false, false, true };

        Phone(g, 385, pcy, 470, 820, 0, s =>
        {
            Text(s, "MÜŞTERİ EKRANI", 1, 22, Gold, 0, -330);
            Text(s, "Online Randevu Al", 0, 32, White, 0, -290);

            FillRR(s, Color.FromArgb(35, 36, 50), -195, -245, 390, 90, 20);
            Text(s, "Saç + Sakal", 1, 28, White, -170, -214, align: 0);
            Text(s, "45 dk · Usta Kemal", 3, 21, Gray, -170, -180, align: 0);
            Text(s, "450 ₺", 0, 32, Gold2, 170, -198, align: 2);

            Text(s, "Müsait Saat Seçin", 2, 23, Gray, -185, -124, align: 0);
            for (int i = 0; i < 6; i++)
            {
                int col = i % 2, row = i / 2;
                float bx = -96 + col * 192;
                float by = -58 + row * 82;
                bool picked = (i == 4 && u >= 1.05);
                if (picked)
                {
                    float ps = (float)EOB(P(u, 1.05, 0.25));
                    FillRR(s, Gold, bx - 84 * ps, by - 32 * ps, 168 * ps, 64 * ps, 16);
                    Text(s, slots[i], 0, 28, Color.FromArgb(20, 15, 5), bx, by);
                }
                else
                {
                    FillRR(s, booked[i] ? Color.FromArgb(26, 27, 36) : Color.FromArgb(44, 46, 62), bx - 82, by - 30, 164, 60, 15);
                    Text(s, booked[i] ? slots[i] + " DOLU" : slots[i], 1, booked[i] ? 21 : 27, booked[i] ? Color.FromArgb(115, 115, 130) : White, bx, by);
                }
            }

            bool ready = u >= 1.05;
            FillRR(s, ready ? Green : Color.FromArgb(48, 50, 64), -190, 185, 380, 76, 22);
            Text(s, "RANDEVUYU ONAYLA", 0, 25, White, 0, 223, alpha: ready ? 1 : 0.5);

            // Parmak dokunuşu
            double fa = P(u, 0.55, 0.15) * (1 - P(u, 1.65, 0.2));
            if (fa > 0)
            {
                float fx, fy;
                if (u < 1.15) { double m = EIO(P(u, 0.55, 0.45)); fx = (float)(120 + (-96 - 120) * m); fy = (float)(320 + (106 - 320) * m); }
                else { double m = EIO(P(u, 1.2, 0.25)); fx = (float)(-96 + (0 + 96) * m); fy = (float)(106 + (223 - 106) * m); }
                Circle(s, A(White, 0.32 * fa), fx, fy, 40);
                Circle(s, A(White, 0.88 * fa), fx, fy, 22);
            }

            // Onay overlay
            double cp = P(u, 1.65, 0.30);
            if (cp > 0)
            {
                using (var b = new SolidBrush(A(Color.Black, 0.62 * Cl(cp * 2.5)))) s.FillRectangle(b, -260, -420, 520, 840);
                var st = s.Save();
                float cs = (float)EOB(cp);
                s.TranslateTransform(0, 0); s.ScaleTransform(cs, cs);
                FillRR(s, Green, -185, -165, 370, 320, 34);
                Circle(s, White, 0, -60, 58);
                Check(s, 0, -60, 56, Green, P(u, 1.78, 0.26), 13);
                Text(s, "ONAYLANDI!", 0, 44, White, 0, 42);
                Text(s, "14:30 · Çakışma Yok", 1, 25, White, 0, 96);
                s.Restore(st);
            }
        });

        // Sağ tarafta: Canlı VİP Paneli Mini Kartı + Sıfır Çakışma Rozeti
        double rp = EOC(P(u, 0.25, 0.4));
        float rx = 655 + (float)((1 - rp) * 380);
        FillRR(g, A(Card, 0.96 * exit), rx, 515, 355, 390, 32);
        StrokeRR(g, A(Gold, 0.7 * exit), 3, rx, 515, 355, 390, 32);
        Text(g, "VİP PANELİ", 0, 28, Gold2, rx + 177, 562, alpha: exit);
        Text(g, "CANLI TAKVİM", 2, 22, Gray, rx + 177, 596, alpha: exit);

        string[] pTimes = { "10:00", "12:30", "14:30" };
        string[] pNames = { "Ali Y.", "Burak D.", u >= 1.7 ? "Murat K." : "Müsait" };
        for (int i = 0; i < 3; i++)
        {
            float iy = 665 + i * 78;
            bool isNew = (i == 2 && u >= 1.7);
            FillRR(g, A(isNew ? Color.FromArgb(14, 72, 54) : Color.FromArgb(32, 34, 46), exit), rx + 22, iy - 28, 311, 58, 16);
            if (isNew) StrokeRR(g, A(Green, exit), 2.5f, rx + 22, iy - 28, 311, 58, 16);
            Text(g, pTimes[i], 1, 24, Gold2, rx + 40, iy, align: 0, alpha: exit);
            Text(g, pNames[i], 2, 24, isNew ? White : Gray, rx + 135, iy, align: 0, alpha: exit, maxW: 185);
        }

        // Çakışma: 0 rozeti
        double zp = P(u, 1.35, 0.32);
        if (zp > 0)
        {
            var stz = g.Save();
            float zs = (float)EOB(zp);
            g.TranslateTransform(rx + 177, 1020);
            g.ScaleTransform(zs, zs);
            FillRR(g, A(Green, 0.95 * exit), -175, -72, 350, 144, 30);
            StrokeRR(g, A(White, 0.85 * exit), 3, -175, -72, 350, 144, 30);
            Text(g, "SAAT ÇAKIŞMASI", 1, 26, Color.FromArgb(225, 255, 242), 0, -28, alpha: exit);
            Text(g, "SIFIR (0)", 0, 50, White, 0, 26, alpha: exit);
            g.Restore(stz);
        }

        CaptionBox(g, new[] {
            "Müşteri linkten kendi randevusunu alır,",
            "saat çakışması sıfıra iner."
        }, Gold, P(u, 0.1, 0.3), exit, 1475);
    }

    // 11.45 - 15.55 sn : 30 dk kala kendi numaranla WhatsApp otomatik hatırlatma
    static void Scene2B(Graphics g, double u)
    {
        double enter = P(u, 0, 0.35);
        double exit = 1 - P(u, 3.85, 0.25);

        Text(g, "OTOMATİK WHATSAPP HATIRLATMA", 0, 50, WaGreen, 540, 232, scale: EOB(P(u, 0, 0.3)), alpha: enter * exit, maxW: 960, glow: 0.7);

        // Üst kart: VİP Paneli Zamanlayıcı
        float topY = 300 + (float)((1 - EOC(enter)) * 60);
        FillRR(g, A(Card, 0.96 * exit), 90, topY, 900, 225, 36);
        StrokeRR(g, A(Gold, 0.65 * exit), 3, 90, topY, 900, 225, 36);

        Text(g, "VİP PANELİ · OTO HATIRLATMA", 1, 28, Gold2, 138, topY + 54, align: 0, alpha: exit);
        FillRR(g, A(Green, 0.22 * exit), 680, topY + 28, 270, 52, 26);
        StrokeRR(g, A(Green, exit), 2, 680, topY + 28, 270, 52, 26);
        Circle(g, A(WaGreen, exit), 710, topY + 54, 10);
        Text(g, "30 DK KALA", 0, 26, White, 825, topY + 54, alpha: exit);

        Text(g, "14:30 · Murat K. (Saç + Sakal)", 0, 38, White, 138, topY + 125, align: 0, alpha: exit, maxW: 780);
        Text(g, "Gönderen: Kendi İşletme Numaran (05XX XXX XX XX)", 2, 28, Gray, 138, topY + 178, align: 0, alpha: exit, maxW: 810);

        // Orta: WhatsApp Mesaj Balonları (Kendi numaran -> Müşteri)
        double mp1 = P(u, 0.45, 0.35);
        if (mp1 > 0)
        {
            var st = g.Save();
            float ms = (float)EOB(mp1);
            g.TranslateTransform(540, 725);
            g.ScaleTransform(ms, ms);
            FillRR(g, A(Color.FromArgb(11, 78, 63), 0.97 * exit), -450, -145, 900, 290, 36);
            StrokeRR(g, A(WaGreen, 0.85 * exit), 3.5f, -450, -145, 900, 290, 36);
            IconChat(g, -372, -62, 42, WaGreen, White);
            Text(g, "Senin Numaran · WhatsApp", 0, 34, WaGreen, -305, -82, align: 0, alpha: exit);
            Text(g, "14:00 · Otomatik Gönderildi ✓✓", 2, 24, Color.FromArgb(190, 238, 222), -305, -42, align: 0, alpha: exit);

            Text(g, "\"Merhaba Murat Bey, 14:30 randevunuza", 1, 34, White, -405, 30, align: 0, alpha: exit, maxW: 820);
            Text(g, "30 dakika kaldı. Salonumuzda bekliyoruz!\"", 1, 34, White, -405, 80, align: 0, alpha: exit, maxW: 820);
            g.Restore(st);
        }

        // Müşteri cevabı
        double mp2 = P(u, 1.25, 0.35);
        if (mp2 > 0)
        {
            var st = g.Save();
            float ms = (float)EOB(mp2);
            g.TranslateTransform(645, 975);
            g.ScaleTransform(ms, ms);
            FillRR(g, A(Color.FromArgb(30, 34, 48), 0.97 * exit), -345, -76, 690, 152, 32);
            StrokeRR(g, A(Color.FromArgb(95, 105, 130), 0.7 * exit), 2.5f, -345, -76, 690, 152, 32);
            Text(g, "Murat K. · Müşteri", 1, 25, Gold2, -305, -36, align: 0, alpha: exit);
            Text(g, "\"Harika ustam, yoldayım geliyorum!\"", 0, 34, White, -305, 18, align: 0, alpha: exit, maxW: 620);
            g.Restore(st);
        }

        // Alt rozet: GELMEYEN MÜŞTERİ BİTER
        double bp = P(u, 1.75, 0.32);
        if (bp > 0)
        {
            var st = g.Save();
            float bs = (float)EOB(bp);
            g.TranslateTransform(540, 1165);
            g.ScaleTransform(bs, bs);
            FillRR(g, A(Green, 0.94 * exit), -330, -48, 660, 96, 48);
            StrokeRR(g, A(White, 0.85 * exit), 3, -330, -48, 660, 96, 48);
            Check(g, -255, 0, 44, White, P(u, 1.85, 0.25), 9);
            Text(g, "GELMEYEN MÜŞTERİ BİTER", 0, 38, White, 22, 0, alpha: exit, maxW: 540);
            g.Restore(st);
        }

        CaptionBox(g, new[] {
            "30 dk kala kendi numaranla WhatsApp'tan",
            "otomatik hatırlatma gider,",
            "gelmeyen müşteri biter."
        }, WaGreen, P(u, 0.1, 0.3), exit, 1485);
    }

    // 11.0 - 14.0 sn : Gelen-gelmeyen müşteri & günlük kasa takibi tek ekranda
    static void Scene2C(Graphics g, double u)
    {
        double enter = P(u, 0, 0.38);

        Text(g, "TÜM KONTROL TEK EKRANDA", 0, 54, Gold2, 540, 232, scale: EOB(P(u, 0, 0.32)), alpha: enter, maxW: 940, glow: 0.7);

        float py = 295 + (float)((1 - EOC(enter)) * 90);
        FillRR(g, A(Card, 0.96), 70, py, 940, 965, 42);
        StrokeRR(g, A(Gold, 0.65), 3.5f, 70, py, 940, 965, 42);

        Text(g, "VİP YÖNETİM PANELİ · BUGÜN", 0, 32, Gold2, 120, py + 58, align: 0);
        FillRR(g, A(Green, 0.22), 770, py + 32, 195, 50, 25);
        Text(g, "CANLI", 0, 26, Green, 868, py + 57);

        // 3 KPI Kutusu: Gelen, Gelmeyen, Günlük Kasa
        float kpiY = py + 112;
        // 1) Gelen
        FillRR(g, Color.FromArgb(16, 48, 39), 110, kpiY, 265, 165, 26);
        StrokeRR(g, A(Green, 0.7), 2.5f, 110, kpiY, 265, 165, 26);
        Text(g, "GELEN MÜŞTERİ", 1, 22, Color.FromArgb(170, 240, 210), 242, kpiY + 42);
        int gelen = (int)Math.Round(14 * EOC(P(u, 0.25, 1.0)));
        Text(g, gelen.ToString(), 0, 74, Green, 242, kpiY + 108);

        // 2) Gelmeyen
        FillRR(g, Color.FromArgb(42, 22, 28), 395, kpiY, 265, 165, 26);
        StrokeRR(g, A(Red, 0.55), 2.5f, 395, kpiY, 265, 165, 26);
        Text(g, "GELMEYEN", 1, 22, Color.FromArgb(245, 175, 175), 527, kpiY + 42);
        Text(g, "0", 0, 74, White, 527, kpiY + 108);

        // 3) Doluluk
        FillRR(g, Color.FromArgb(46, 36, 16), 680, kpiY, 290, 165, 26);
        StrokeRR(g, A(Gold, 0.7), 2.5f, 680, kpiY, 290, 165, 26);
        Text(g, "DOLULUK", 1, 22, Gold2, 825, kpiY + 42);
        int dol = (int)Math.Round(100 * EOC(P(u, 0.35, 1.0)));
        Text(g, "%" + dol, 0, 68, Gold2, 825, kpiY + 108);

        // Büyük Günlük Kasa Kartı
        float kasaY = py + 305;
        FillRR(g, Color.FromArgb(14, 38, 33), 110, kasaY, 860, 210, 30);
        StrokeRR(g, A(Green, 0.85), 3, 110, kasaY, 860, 210, 30);
        Text(g, "GÜNLÜK KASA TOPLAMI", 1, 28, Gray, 540, kasaY + 48);
        double kasaVal = 6450 * EOC(P(u, 0.3, 1.35));
        double kasaRound = Math.Round(kasaVal / 50) * 50;
        double pop = u > 1.65 ? 1 + 0.08 * Math.Exp(-(u - 1.65) * 9) : 1.0;
        Text(g, kasaRound.ToString("N0", TR) + " ₺", 0, 114, Green, 540, kasaY + 132, scale: pop, glow: 0.9);

        // Canlı Randevu & Kasa Satırları
        string[] rTime = { "13:00", "14:30", "16:00", "17:30" };
        string[] rName = { "Ali Yılmaz", "Murat Kaya", "Emre Şahin", "Burak Demir" };
        string[] rStat = { "GELDİ · +450 ₺", "GELDİ · +500 ₺", "GELDİ · +450 ₺", "ONAYLI · 500 ₺" };
        for (int i = 0; i < 4; i++)
        {
            double rp = EOC(P(u, 0.35 + i * 0.16, 0.32));
            float off = (float)((1 - rp) * 180);
            float ry = py + 585 + i * 90;
            FillRR(g, A(Color.FromArgb(30, 32, 44), rp), 110 + off, ry - 34, 860, 72, 20);
            Text(g, rTime[i], 1, 30, Gold2, 140 + off, ry, align: 0, alpha: rp);
            Text(g, rName[i], 2, 30, White, 265 + off, ry, align: 0, alpha: rp, maxW: 300);

            bool done = i < 3;
            FillRR(g, A(done ? Color.FromArgb(16, 130, 92) : Color.FromArgb(46, 84, 155), rp), 655 + off, ry - 24, 290, 48, 24);
            Text(g, rStat[i], 1, 24, White, 800 + off, ry, alpha: rp, maxW: 265);
        }

        CaptionBox(g, new[] {
            "Gelen-gelmeyen müşteri ve günlük kasa takibi",
            "tek ekranda toplanır."
        }, Gold, P(u, 0.12, 0.3), 1.0, 1475);

        Text(g, "viprandevusistemi.com.tr", 1, 34, Gold2, 540, 1660, alpha: P(u, 0.6, 0.4));
    }

    // ---------------- KARE ----------------
    static readonly double[] Cuts = { 1.80, 3.95, 6.00, 8.15, 11.45, 15.55 };

    public static void DrawFrame(Graphics g, double t)
    {
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.CompositingQuality = CompositingQuality.HighQuality;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        g.TextRenderingHint = TextRenderingHint.AntiAlias;

        double beat = (t * 2) % 1.0;
        double pulse = (t >= 8.15 ? 0.9 : 0.5) * Math.Exp(-beat * 5);
        DrawBg(g, t, pulse);

        // Sarsıntı (sorun vuruşları + 8.15 sn çözüm drop'u)
        double sh = 0;
        foreach (double s in new double[] { 0.0, 1.80, 3.95, 6.00 })
            if (t >= s && t < 7.80) sh = Math.Max(sh, 24 * Math.Exp(-(t - s) * 14));
        if (t >= 8.15) sh = Math.Max(sh, 26 * Math.Exp(-(t - 8.15) * 12));
        float shx = (float)(sh * Math.Sin(t * 95)), shy = (float)(sh * Math.Cos(t * 81));

        double lastCut = -10;
        foreach (double c in Cuts) if (t >= c) lastCut = c;
        float pz = lastCut < 0 ? 1f : (float)(1 + 0.06 * (1 - EOC(P(t, lastCut, 0.25))));

        var st = g.Save();
        g.TranslateTransform(540 + shx, 960 + shy);
        g.ScaleTransform(pz, pz);
        g.TranslateTransform(-540, -960);

        if (t < 8.15)
        {
            Scene1(g, t);
        }
        else
        {
            HeaderBrand(g, P(t, 8.15, 0.28));
            if (t < 11.45) Scene2A(g, t - 8.15);
            else if (t < 15.55) Scene2B(g, t - 11.45);
            else Scene2C(g, t - 15.55);
        }

        g.Restore(st);

        // Geçiş flaşları
        double[] ft = { 1.80, 3.95, 6.00, 8.15, 11.45, 15.55 };
        double[] fs = { 0.30, 0.30, 0.32, 0.92, 0.22, 0.22 };
        for (int i = 0; i < ft.Length; i++)
        {
            double d = t - ft[i];
            if (d >= 0 && d < 0.45)
            {
                Color fc = i < 3 ? Red : (i == 3 ? Gold2 : White);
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
    static double Duck(double t) { return t < 8.15 ? 1 : 1 - 0.50 * Math.Exp(-(((t - 8.15) % 0.5)) * 9); }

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
    static void AlertBeep(double t0, double amp)
    {
        Tone(t0, 0.14, 880, amp * 0.5, 16, 0.004);
        Tone(t0 + 0.06, 0.16, 660, amp * 0.4, 14, 0.004);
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
        L = new float[n]; R = new float[n]; rnd = new Random(11);

        // --- 0 - 8.15 sn: Gerilimli sorun yağmuru
        foreach (double f in new double[] { 110, 130.81, 164.81 })
            Tone(0, 7.9, f, 0.036, 0.06, 0.25, 0, false, 0.003);

        for (double b = 0; b < 7.6; b += 0.5) Kick(b, 0.42);
        for (double b = 0.25; b < 7.6; b += 0.5) Hat(b, 0.10, 0.25);
        for (double b = 0; b < 7.6; b += 0.25) Bass(b, 0.22, 55, 0.10);

        foreach (double hit in new double[] { 0.02, 1.80, 3.95, 6.00 })
        {
            Kick(hit, 0.85);
            Clap(hit, 0.45);
            AlertBeep(hit + 0.02, 0.22);
        }

        // 7.50 - 8.15 sn: Riser + hızlı build-up
        Riser(7.50, 0.65, 0.52);
        for (double b = 7.70; b < 8.15; b += 0.0625) Clap(b, 0.14 + 0.55 * (b - 7.70));

        // --- 8.15 - 19.0 sn: DROP ve pozitif VIP groove
        Impact(8.15, 0.98);
        double[][] chords = {
            new double[] { 220, 261.63, 329.63 },
            new double[] { 174.61, 220, 261.63 },
            new double[] { 261.63, 329.63, 392 },
            new double[] { 196, 246.94, 293.66 }
        };
        double[] roots = { 55, 43.65, 65.41, 49.0 };
        int[] bassPat = { 1, 1, 2, 1, 1, 2, 1, 2 };
        int[] arp = { 0, 1, 2, 1, 0, 2, 1, 2 };

        double end = 18.75;
        for (double bar = 8.15; bar < end; bar += 2.0)
        {
            int ci = (int)Math.Round((bar - 8.15) / 2.0) % 4;
            foreach (double f in chords[ci]) Tone(bar, 2.0, f, 0.032, 0.22, 0.2, 0, true, 0.004);
            for (int e = 0; e < 8; e++)
            {
                double tt = bar + e * 0.25;
                if (tt >= end) break;
                Bass(tt, 0.23, roots[ci] * bassPat[e], 0.15);
                Tone(tt, 0.24, chords[ci][arp[e]] * 2, 0.040, 11, 0.002, e % 2 == 0 ? -0.35 : 0.35);
            }
        }
        for (double b = 8.15; b < end; b += 0.5) Kick(b, b == 8.15 ? 0 : 0.76);
        for (double b = 8.65; b < end; b += 1.0) Clap(b, 0.34);
        for (double b = 8.40; b < end; b += 0.5) Hat(b, 0.12, 0.25);
        for (double b = 8.275; b < end; b += 0.25) Hat(b, 0.05, -0.25);

        // Sahne 2 UI efektleri
        Click(9.20, 0.42); Click(9.62, 0.42);
        Ding(9.82, 0.24);
        Whoosh(11.30, 0.32, 0.28);
        Pop(11.90, 0.34); Pop(12.70, 0.32); Ding(13.20, 0.20);
        Whoosh(15.40, 0.32, 0.28);
        KaChing(17.15, 0.32);
        Ding(18.35, 0.15);

        // Master + normalize
        double peak = 0;
        for (int i = 0; i < n; i++)
        {
            double tt = (double)i / SR;
            double fade = tt > 18.35 ? Math.Max(0, (DUR - tt) / 0.65) : 1;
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
