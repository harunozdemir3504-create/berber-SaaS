// VIP Randevu - Instagram Reels Reklam Videosu Renderer
// 1080x1920 (9:16), 30 fps, 22 sn, sentezlenmiş müzik + efektler
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;

public static class InstagramAd
{
    public const int W = 1080, H = 1920, FPS = 30;
    public const double DUR = 22.0;

    static readonly Color Gold = Color.FromArgb(245, 158, 11);
    static readonly Color Gold2 = Color.FromArgb(253, 214, 99);
    static readonly Color GoldDark = Color.FromArgb(190, 105, 0);
    static readonly Color Green = Color.FromArgb(16, 185, 129);
    static readonly Color Red = Color.FromArgb(239, 68, 68);
    static readonly Color Blue = Color.FromArgb(59, 130, 246);
    static readonly Color White = Color.FromArgb(255, 255, 255);
    static readonly Color Gray = Color.FromArgb(165, 165, 180);
    static readonly Color Bg = Color.FromArgb(7, 7, 12);
    static readonly Color Card = Color.FromArgb(22, 22, 31);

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
        if (r * 2 > h) r = h / 2; if (r * 2 > w) r = w / 2;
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

    // align: 0 sol, 1 orta, 2 sağ ; y = dikey merkez
    static GraphicsPath MakeText(string s, int kind, float size, float x, float y, int align, double scale, float maxW)
    {
        var p = new GraphicsPath();
        FontFamily ff; FontStyle st; Kind(kind, out ff, out st);
        using (var sf = new StringFormat(StringFormat.GenericTypographic))
        {
            sf.Alignment = StringAlignment.Center; sf.LineAlignment = StringAlignment.Center;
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
                float[] ws = { 46, 28, 14 };
                foreach (float w in ws)
                    using (var pen = new Pen(A(gc, glow * alpha * 0.13), w)) { pen.LineJoin = LineJoin.Round; g.DrawPath(pen, p); }
            }
            if (outW > 0)
                using (var pen = new Pen(A(outCol, alpha), outW)) { pen.LineJoin = LineJoin.Round; g.DrawPath(pen, p); }
            using (var b = new SolidBrush(A(col, alpha * col.A / 255.0))) g.FillPath(b, p);
        }
    }

    static void Orb(Graphics g, float cx, float cy, float r, Color c, double a)
    {
        using (var path = new GraphicsPath())
        {
            path.AddEllipse(cx - r, cy - r, 2 * r, 2 * r);
            using (var b = new PathGradientBrush(path))
            {
                b.CenterColor = A(c, a);
                b.SurroundColors = new[] { Color.FromArgb(0, c.R, c.G, c.B) };
                var bl = new Blend();
                bl.Factors = new float[] { 0f, 0.15f, 0.45f, 1f };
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
        PointF[] pts = { new PointF(-180, 80), new PointF(-215, -95), new PointF(-95, 0), new PointF(0, -135),
                         new PointF(95, 0), new PointF(215, -95), new PointF(180, 80) };
        using (var lg = new LinearGradientBrush(new PointF(0, -140), new PointF(0, 145), A(Gold2, alpha), A(GoldDark, alpha)))
        {
            g.FillPolygon(lg, pts);
            FillRR(g, lg, -188, 92, 376, 50, 16);
        }
        Circle(g, A(Gold2, alpha), -215, -95, 24); Circle(g, A(Gold2, alpha), 0, -135, 26); Circle(g, A(Gold2, alpha), 215, -95, 24);
        Circle(g, A(Red, alpha), -95, 117, 12); Circle(g, A(Green, alpha), 0, 117, 14); Circle(g, A(Red, alpha), 95, 117, 12);
        g.Restore(st);
    }

    static void Phone(Graphics g, float cx, float cy, float w, float h, float angle, Action<Graphics> screen)
    {
        var st = g.Save();
        g.TranslateTransform(cx, cy); g.RotateTransform(angle);
        FillRR(g, Color.FromArgb(120, 0, 0, 0), -w / 2 + 14, -h / 2 + 34, w, h, 72);
        using (var lg = new LinearGradientBrush(new PointF(-w / 2, -h / 2), new PointF(w / 2, h / 2), Gold2, Color.FromArgb(110, 62, 8)))
            FillRR(g, lg, -w / 2 - 8, -h / 2 - 8, w + 16, h + 16, 80);
        FillRR(g, Color.FromArgb(12, 12, 18), -w / 2, -h / 2, w, h, 72);
        using (var sp = RR(-w / 2 + 16, -h / 2 + 16, w - 32, h - 32, 58))
        {
            using (var lg = new LinearGradientBrush(new PointF(0, -h / 2), new PointF(0, h / 2), Color.FromArgb(30, 30, 44), Color.FromArgb(11, 11, 17)))
                g.FillPath(lg, sp);
            var st2 = g.Save();
            g.SetClip(sp, CombineMode.Intersect);
            if (screen != null) screen(g);
            g.Restore(st2);
        }
        FillRR(g, Color.Black, -70, -h / 2 + 30, 140, 36, 18);
        g.Restore(st);
    }

    // basit ikonlar (yerel merkez etrafında)
    static void IconBan(Graphics g, float cx, float cy, float r, Color c)
    {
        using (var pen = new Pen(c, r * 0.22f)) { g.DrawEllipse(pen, cx - r, cy - r, 2 * r, 2 * r); pen.StartCap = pen.EndCap = LineCap.Round; g.DrawLine(pen, cx - r * 0.7f, cy + r * 0.7f, cx + r * 0.7f, cy - r * 0.7f); }
    }
    static void IconChat(Graphics g, float cx, float cy, float r, Color c, Color inner)
    {
        Circle(g, c, cx, cy, r);
        using (var b = new SolidBrush(c)) g.FillPolygon(b, new[] { new PointF(cx - r * 0.75f, cy + r * 0.45f), new PointF(cx - r * 1.05f, cy + r * 1.1f), new PointF(cx - r * 0.1f, cy + r * 0.92f) });
        Check(g, cx, cy, r * 0.95f, inner, 1, r * 0.22f);
    }
    static void IconClock(Graphics g, float cx, float cy, float r, Color c)
    {
        using (var pen = new Pen(c, r * 0.2f)) { pen.StartCap = pen.EndCap = LineCap.Round; g.DrawEllipse(pen, cx - r, cy - r, 2 * r, 2 * r); g.DrawLine(pen, cx, cy, cx, cy - r * 0.6f); g.DrawLine(pen, cx, cy, cx + r * 0.45f, cy + r * 0.2f); }
    }

    // ---------------- arka plan ----------------
    static float[] px, py, psz, pspd, pph;
    static void InitParticles()
    {
        var rnd = new Random(7); int n = 55;
        px = new float[n]; py = new float[n]; psz = new float[n]; pspd = new float[n]; pph = new float[n];
        for (int i = 0; i < n; i++) { px[i] = (float)rnd.NextDouble(); py[i] = (float)rnd.NextDouble(); psz[i] = 2 + (float)rnd.NextDouble() * 5; pspd[i] = 0.3f + (float)rnd.NextDouble(); pph[i] = (float)(rnd.NextDouble() * 6.28); }
    }

    static void DrawBg(Graphics g, double t, double pulse)
    {
        g.Clear(Bg);
        double warm = P(t, 6.0, 1.0); // kırmızıdan altına geçiş
        Color orbA = Lerp(Color.FromArgb(200, 40, 40), Gold, warm);
        Color orbB = Lerp(Color.FromArgb(120, 30, 60), Green, warm);
        Orb(g, W * 0.22f + (float)(Math.Sin(t * 0.7) * 140), H * 0.27f + (float)(Math.Cos(t * 0.5) * 110), 780, orbA, 0.30 + 0.12 * pulse);
        Orb(g, W * 0.8f + (float)(Math.Cos(t * 0.6) * 130), H * 0.74f + (float)(Math.Sin(t * 0.8) * 130), 820, orbB, 0.24 + 0.08 * pulse);
        for (int i = 0; i < px.Length; i++)
        {
            float x = px[i] * W + (float)Math.Sin(t * pspd[i] + pph[i]) * 30;
            float y = (float)(((py[i] * H - t * pspd[i] * 90) % H + H) % H);
            double a = 0.12 + 0.3 * (0.5 + 0.5 * Math.Sin(t * 2.5 * pspd[i] + pph[i]));
            Circle(g, A(Lerp(Color.FromArgb(255, 120, 120), Gold2, warm), a), x, y, psz[i] * 0.6f);
        }
    }
    static Color Lerp(Color a, Color b, double k)
    {
        k = Cl(k);
        return Color.FromArgb(255, (int)(a.R + (b.R - a.R) * k), (int)(a.G + (b.G - a.G) * k), (int)(a.B + (b.B - a.B) * k));
    }

    // ---------------- SAHNELER ----------------

    // 0 - 3 sn : Kanca - telefon çilesi
    static void Scene1(Graphics g, double t)
    {
        double ringing = t < 2.7 ? 1 : 0;
        float ang = (float)(Math.Sin(t * 48) * 5 * ringing);
        double enter = EOC(P(t, 0, 0.4));
        float cy = 640 + (float)((1 - enter) * 500);
        if (ringing > 0)
            for (int k = 0; k < 3; k++)
            {
                double ph = (t * 1.4 + k / 3.0) % 1.0;
                float r = (float)(300 + ph * 240);
                using (var pen = new Pen(A(Gold, (1 - ph) * 0.85 * enter), 9))
                {
                    pen.StartCap = LineCap.Round; pen.EndCap = LineCap.Round;
                    g.DrawArc(pen, 540 - r, cy - r, 2 * r, 2 * r, -35, 70);
                    g.DrawArc(pen, 540 - r, cy - r, 2 * r, 2 * r, 145, 70);
                }
            }
        Phone(g, 540, cy, 400, 740, ang, s =>
        {
            Text(s, "Gelen Arama", 3, 30, Gray, 0, -250);
            using (var b = new LinearGradientBrush(new PointF(-70, -200), new PointF(70, -60), Gold2, Gold)) s.FillEllipse(b, -70, -200, 140, 140);
            Text(s, "M", 0, 72, Color.FromArgb(25, 20, 10), 0, -130);
            Text(s, "Müşteri Murat", 1, 40, White, 0, -15, maxW: 330);
            Text(s, "randevu için arıyor...", 3, 26, Gray, 0, 35);
            Circle(s, Red, -100, 225, 55);
            using (var pen = new Pen(White, 10)) { pen.StartCap = pen.EndCap = LineCap.Round; s.DrawLine(pen, -125, 225, -75, 225); }
            float gr = (float)(55 * (1 + 0.12 * Math.Sin(t * 14)));
            Circle(s, Green, 100, 225, gr);
            Check(s, 100, 225, 50, White, 1, 10);
        });
        double bp = P(t, 0.3, 0.35);
        if (bp > 0)
        {
            int cnt = 1 + (int)Math.Floor(16 * EOC(P(t, 0.35, 2.2)));
            float bs = (float)EOB(bp);
            float bx = 540 + 185, by = cy - 355, r = 64 * bs;
            Circle(g, White, bx, by, r + 7 * bs);
            Circle(g, Red, bx, by, r);
            Text(g, cnt.ToString(), 0, 62, White, bx, by, scale: bs);
        }
        Text(g, "USTAM,", 0, 86, Gold, 540, 1150, scale: EOB(P(t, 0.15, 0.35)), alpha: P(t, 0.15, 0.12), glow: 0.7);
        Text(g, "TELEFON YİNE Mİ", 0, 120, White, 540, 1285, scale: EOB(P(t, 0.5, 0.35)), alpha: P(t, 0.5, 0.12), maxW: 960);
        Text(g, "ÇALIYOR?", 0, 190, White, 540, 1455, scale: EOB(P(t, 0.85, 0.4)) * (1 + 0.025 * Math.Sin(t * 22)), alpha: P(t, 0.85, 0.12), maxW: 980, glow: 1.2, glowCol: Red);
        Text(g, "Elin köpükteyken... 17. kez!", 2, 46, Gray, 540, 1610, alpha: P(t, 1.6, 0.3), scale: 0.9 + 0.1 * EOC(P(t, 1.6, 0.4)));
    }

    // 3 - 6 sn : Acı - gelmeyen müşteri
    static void Scene2(Graphics g, double t)
    {
        double u = t - 3;
        Text(g, "RANDEVU ALDI,", 0, 84, White, 540, 330, scale: EOB(P(u, 0.0, 0.3)), alpha: P(u, 0, 0.1), maxW: 960);
        Text(g, "AMA GELMEDİ!", 0, 128, Red, 540, 465, scale: EOB(P(u, 0.3, 0.35)), alpha: P(u, 0.3, 0.1), maxW: 980, glow: 0.9);

        double pe = EOC(P(u, 0.1, 0.35));
        float panelY = 590 + (float)((1 - pe) * 80);
        FillRR(g, A(Card, 0.92 * pe), 80, panelY, 920, 560, 40);
        StrokeRR(g, A(Color.FromArgb(70, 70, 90), pe), 2, 80, panelY, 920, 560, 40);
        Text(g, "Bugünün Randevuları", 1, 40, A(Gold, pe), 130, panelY + 65, align: 0, alpha: pe);
        string[] times = { "14:00", "15:00", "16:00" };
        string[] names = { "Mehmet K.", "Burak D.", "Emre S." };
        for (int i = 0; i < 3; i++)
        {
            double rp = EOC(P(u, 0.2 + i * 0.12, 0.35));
            float off = (float)((1 - rp) * 900);
            float ry = panelY + 175 + i * 135;
            FillRR(g, A(Color.FromArgb(34, 34, 46), rp), 110 + off, ry - 52, 860, 104, 26);
            Text(g, times[i], 1, 44, Gold, 145 + off, ry, align: 0, alpha: rp);
            Text(g, names[i], 2, 44, White, 300 + off, ry, align: 0, alpha: rp);
            double sp = P(u, 0.8 + i * 0.4, 0.18);
            if (sp > 0)
            {
                float ss = (float)(1 + 1.4 * (1 - EOC(sp)));
                var st = g.Save();
                g.TranslateTransform(825, ry); g.RotateTransform(-8); g.ScaleTransform(ss, ss);
                FillRR(g, A(Red, sp), -125, -40, 250, 80, 18);
                StrokeRR(g, A(White, sp * 0.9), 4, -125, -40, 250, 80, 18);
                Text(g, "GELMEDİ", 0, 40, White, 0, 0, alpha: sp);
                g.Restore(st);
            }
        }
        int stamps = 0;
        for (int i = 0; i < 3; i++) if (u >= 0.8 + i * 0.4) stamps++;
        if (stamps > 0)
        {
            double last = 0.8 + (stamps - 1) * 0.4;
            double pop = 1 + 0.18 * Math.Exp(-(u - last) * 12);
            string val = "-" + (stamps * 450).ToString("N0", TR) + " ₺";
            Text(g, "KAYIP", 1, 36, Gray, 540, 1255, alpha: P(u, 0.8, 0.2));
            Text(g, val, 0, 120, White, 540, 1355, scale: pop, glow: 0.8, glowCol: Red);
        }
        Text(g, "BOŞ KOLTUK = BOŞ KASA", 0, 92, Red, 540, 1510, scale: EOB(P(u, 2.0, 0.35)), alpha: P(u, 2.0, 0.1), maxW: 960, glow: 0.8);
    }

    // 6 - 7 sn : "ARTIK BİTTİ."
    static void Scene3(Graphics g, double t)
    {
        double u = t - 6;
        Text(g, "ARTIK", 0, 210, White, 540, 790, scale: EOB(P(u, 0.0, 0.3)), alpha: P(u, 0, 0.08), maxW: 900);
        double bp = P(u, 0.35, 0.3);
        if (bp > 0)
        {
            double glitch = Math.Max(0, 1 - (u - 0.35) / 0.25);
            float gx = (float)(glitch * 18 * Math.Sin(u * 120));
            if (glitch > 0)
            {
                Text(g, "BİTTİ.", 0, 270, Color.FromArgb(255, 0, 80), 540 - 14 + gx, 1040, scale: EOB(bp), alpha: 0.6 * glitch, maxW: 960);
                Text(g, "BİTTİ.", 0, 270, Color.FromArgb(0, 220, 255), 540 + 14 - gx, 1040, scale: EOB(bp), alpha: 0.6 * glitch, maxW: 960);
            }
            Text(g, "BİTTİ.", 0, 270, Gold, 540, 1040, scale: EOB(bp), alpha: P(u, 0.35, 0.06), maxW: 960, glow: 1.2);
        }
    }

    // 7 - 8.5 sn : logo patlaması
    static void Scene4(Graphics g, double t)
    {
        double u = t - 7;
        float cx = 540, cy = 760;
        double ra = EOC(P(u, 0, 0.5));
        for (int i = 0; i < 14; i++)
        {
            double ang = (i * (360.0 / 14) + u * 18) * Math.PI / 180;
            double w = 3.5 * Math.PI / 180;
            PointF[] tri = { new PointF(cx, cy),
                new PointF(cx + (float)(Math.Cos(ang - w) * 1500), cy + (float)(Math.Sin(ang - w) * 1500)),
                new PointF(cx + (float)(Math.Cos(ang + w) * 1500), cy + (float)(Math.Sin(ang + w) * 1500)) };
            using (var b = new SolidBrush(A(Gold, 0.07 * ra))) g.FillPolygon(b, tri);
        }
        for (int k = 0; k < 2; k++)
        {
            double ph = P(u, k * 0.15, 0.8);
            if (ph > 0 && ph < 1)
            {
                float r = (float)(60 + EOC(ph) * 950);
                using (var pen = new Pen(A(Gold2, (1 - ph) * 0.8), (float)(18 * (1 - ph) + 2))) g.DrawEllipse(pen, cx - r, cy - r, 2 * r, 2 * r);
            }
        }
        Orb(g, cx, cy, 420, Gold, 0.45 * ra);
        Crown(g, cx, cy - 40, (float)(EOB(P(u, 0, 0.45)) * 1.05), (float)((1 - EOC(P(u, 0, 0.5))) * -25), P(u, 0, 0.08));

        double lp = P(u, 0.2, 0.4);
        if (lp > 0)
        {
            using (var path = MakeText("VIP RANDEVU", 0, 158, 540, 1010, 1, EOB(lp), 960))
            {
                foreach (float w in new float[] { 46, 26, 12 })
                    using (var pen = new Pen(A(Gold, 0.12 * Cl(lp * 3)), w)) { pen.LineJoin = LineJoin.Round; g.DrawPath(pen, path); }
                using (var lg = new LinearGradientBrush(new PointF(0, 930), new PointF(0, 1090), A(Gold2, Cl(lp * 4)), A(GoldDark, Cl(lp * 4))))
                    g.FillPath(lg, path);
                double sh = P(u, 0.6, 0.6);
                if (sh > 0 && sh < 1)
                {
                    var st = g.Save();
                    g.SetClip(path, CombineMode.Intersect);
                    float bx = (float)(-200 + EIO(sh) * 1500);
                    PointF[] band = { new PointF(bx, 900), new PointF(bx + 110, 900), new PointF(bx - 40, 1120), new PointF(bx - 150, 1120) };
                    using (var b = new SolidBrush(Color.FromArgb(170, 255, 255, 255))) g.FillPolygon(b, band);
                    g.Restore(st);
                }
            }
        }
        Text(g, "S İ S T E M İ", 1, 54, White, 540, 1140, alpha: P(u, 0.45, 0.25));
        Text(g, "Berberler için akıllı randevu", 2, 48, Gray, 540, 1260, alpha: P(u, 0.7, 0.3), scale: 0.92 + 0.08 * EOC(P(u, 0.7, 0.4)));
    }

    static void Watermark(Graphics g, double alpha)
    {
        Crown(g, 382, 118, 0.12f, 0, alpha);
        Text(g, "VIP RANDEVU", 0, 40, Gold, 420, 120, align: 0, alpha: alpha);
    }

    // 8.5 - 11.5 sn : telefon demo
    static void Scene5(Graphics g, double t)
    {
        double u = t - 8.5;
        Watermark(g, 0.9);
        Text(g, "10 SANİYEDE", 0, 118, Gold, 540, 255, scale: EOB(P(u, 0.0, 0.3)), alpha: P(u, 0, 0.1), glow: 0.7, maxW: 960);
        Text(g, "RANDEVU", 0, 96, White, 540, 370, scale: EOB(P(u, 0.15, 0.3)), alpha: P(u, 0.15, 0.1));

        double pe = EOC(P(u, 0.0, 0.5));
        float pcy = 960 + (float)((1 - pe) * 1300);
        string[] slots = { "10:00", "11:00", "12:30", "13:30", "14:30", "15:30", "16:30", "17:30", "18:30" };
        bool[] booked = { false, true, false, true, false, false, false, true, false };

        Phone(g, 540, pcy, 540, 1000, 0, s =>
        {
            Text(s, "ATELIER NOIR", 0, 36, Gold, 0, -405);
            Text(s, "Online Randevu", 3, 26, Gray, 0, -362);
            FillRR(s, Color.FromArgb(36, 36, 50), -225, -320, 450, 104, 22);
            Text(s, "Saç + Sakal", 1, 32, White, -195, -285, align: 0);
            Text(s, "45 dk · Usta Kemal", 3, 24, Gray, -195, -245, align: 0);
            Text(s, "450 ₺", 0, 36, Gold, 198, -268, align: 2);
            Text(s, "Saat seç", 2, 26, Gray, -210, -178, align: 0);
            for (int i = 0; i < 9; i++)
            {
                int c = i % 3, r = i / 3;
                float ccx = -145 + c * 145, ccy = -105 + r * 85;
                bool picked = i == 4 && u >= 1.25;
                if (picked)
                {
                    float ps = (float)EOB(P(u, 1.25, 0.25));
                    float sw = 130 * (0.8f + 0.2f * ps) * (1 + 0.06f), shh = 70 * (0.8f + 0.2f * ps) * 1.06f;
                    FillRR(s, Gold, ccx - sw / 2, ccy - shh / 2, sw, shh, 16);
                    Text(s, slots[i], 0, 30, Color.FromArgb(20, 15, 5), ccx, ccy);
                }
                else
                {
                    FillRR(s, booked[i] ? Color.FromArgb(28, 28, 38) : Color.FromArgb(44, 44, 60), ccx - 65, ccy - 35, 130, 70, 16);
                    Text(s, slots[i], 1, 28, booked[i] ? Color.FromArgb(80, 80, 95) : White, ccx, ccy);
                    if (booked[i]) using (var pen = new Pen(Color.FromArgb(90, 90, 105), 3)) s.DrawLine(pen, ccx - 42, ccy, ccx + 42, ccy);
                }
            }
            bool ready = u >= 1.25;
            FillRR(s, ready ? Green : Color.FromArgb(50, 50, 64), -215, 200, 430, 90, 26);
            Text(s, "RANDEVUYU ONAYLA", 1, 30, White, 0, 245, alpha: ready ? 1 : 0.5);
            Text(s, "Uygulama indirmeden · üyeliksiz", 3, 22, Gray, 0, 345);

            // parmak
            double fa = P(u, 0.6, 0.15) * (1 - P(u, 1.85, 0.2));
            if (fa > 0)
            {
                float fx, fy;
                if (u < 1.3) { double m = EIO(P(u, 0.6, 0.55)); fx = (float)(170 + (0 - 170) * m); fy = (float)(420 + (-20 - 420) * m); }
                else { double m = EIO(P(u, 1.4, 0.25)); fx = 0; fy = (float)(-20 + (245 + 20) * m); }
                foreach (double tap in new double[] { 1.2, 1.7 })
                {
                    double rp = P(u, tap, 0.35);
                    if (rp > 0 && rp < 1) using (var pen = new Pen(A(White, (1 - rp) * 0.8), 5)) { float rr = (float)(26 + rp * 70); s.DrawEllipse(pen, fx - rr, fy - rr, 2 * rr, 2 * rr); }
                }
                Circle(s, A(White, 0.3 * fa), fx, fy, 46);
                Circle(s, A(White, 0.85 * fa), fx, fy, 26);
            }

            // onay
            double cp = P(u, 1.9, 0.35);
            if (cp > 0)
            {
                using (var b = new SolidBrush(A(Color.Black, 0.6 * Cl(cp * 3)))) s.FillRectangle(b, -300, -520, 600, 1040);
                var st = s.Save();
                float cs = (float)EOB(cp);
                s.TranslateTransform(0, -10); s.ScaleTransform(cs, cs);
                FillRR(s, Green, -220, -230, 440, 440, 40);
                Circle(s, White, 0, -95, 80);
                Check(s, 0, -95, 78, Green, P(u, 2.05, 0.3), 16);
                Text(s, "ONAYLANDI!", 0, 56, White, 0, 40);
                Text(s, "Bugün 14:30 · Usta Kemal", 1, 28, White, 0, 105, maxW: 400);
                Text(s, "WhatsApp fişi gönderildi", 3, 24, Color.FromArgb(220, 255, 255, 255), 0, 150);
                s.Restore(st);
            }
        });

        double bp = P(u, 2.3, 0.3);
        if (bp > 0)
        {
            var st = g.Save();
            float bs = (float)EOB(bp);
            g.TranslateTransform(740, 1390); g.ScaleTransform(bs, bs);
            FillRR(g, Color.FromArgb(110, 0, 0, 0), -262, -58, 540, 140, 30);
            FillRR(g, Color.FromArgb(0, 92, 75), -270, -70, 540, 140, 30);
            using (var b = new SolidBrush(Color.FromArgb(0, 92, 75))) g.FillPolygon(b, new[] { new PointF(230, 40), new PointF(290, 75), new PointF(200, 70) });
            IconChat(g, -205, -5, 34, Color.FromArgb(37, 211, 102), White);
            Text(g, "Randevunuz onaylandı", 1, 32, White, -150, -25, align: 0, maxW: 400);
            Text(g, "14:30 · Saç + Sakal · 450 ₺", 3, 26, Color.FromArgb(215, 240, 232), -150, 25, align: 0, maxW: 400);
            g.Restore(st);
        }
        Text(g, "Uygulama yok · Üyelik yok", 2, 54, White, 540, 1585, alpha: P(u, 0.6, 0.3), maxW: 960);
    }

    // 11.5 - 14.5 sn : özellikler
    static void Scene6(Graphics g, double t)
    {
        double u = t - 11.5;
        Watermark(g, 0.9);
        Text(g, "HEPSİ TEK PANELDE", 0, 96, Gold, 540, 290, scale: EOB(P(u, 0, 0.3)), alpha: P(u, 0, 0.1), maxW: 960, glow: 0.7);
        string[] titles = { "Kara Liste", "Otomatik Kapora", "Ücretsiz WhatsApp Hatırlatma", "Yedek Müşteri Radarı" };
        string[] subs = { "Gelmeyen bir daha randevu alamaz", "IBAN kilidiyle randevu garanti", "SMS paketine tek kuruş yok", "Boşalan saat 1 dakikada dolar" };
        Color[] cols = { Red, Gold, Green, Blue };
        for (int i = 0; i < 4; i++)
        {
            double ip = P(u, 0.5 + i * 0.5, 0.35);
            if (ip <= 0) continue;
            float off = (float)((1 - EOC(ip)) * -1100);
            float cy = 520 + i * 240;
            double a = Cl(ip * 2.5);
            FillRR(g, A(Card, 0.95 * a), 80 + off, cy - 100, 920, 200, 40);
            using (var p = RR(80 + off, cy - 100, 920, 200, 40))
            using (var pen = new Pen(A(cols[i], 0.55 * a), 3)) g.DrawPath(pen, p);
            FillRR(g, A(cols[i], a), 80 + off, cy - 60, 10, 120, 5);
            float ix = 195 + off;
            Circle(g, A(cols[i], 0.2 * a), ix, cy, 66);
            Circle(g, A(cols[i], a), ix, cy, 52);
            Color ic = A(White, a);
            if (i == 0) IconBan(g, ix, cy, 26, ic);
            else if (i == 1) Text(g, "₺", 0, 60, White, ix, cy, alpha: a);
            else if (i == 2) IconChat(g, ix, cy - 3, 24, ic, A(cols[i], a));
            else IconClock(g, ix, cy, 26, ic);
            Text(g, titles[i], 0, 50, White, 290 + off, cy - 30, align: 0, alpha: a, maxW: 680);
            Text(g, subs[i], 2, 33, Gray, 290 + off, cy + 36, align: 0, alpha: a, maxW: 680);
        }
        Text(g, "+ Ciro takibi · Çoklu usta · QR afiş", 2, 40, Gold2, 540, 1500, alpha: P(u, 2.5, 0.3), scale: 0.9 + 0.1 * EOB(P(u, 2.5, 0.35)), maxW: 960);
    }

    // 14.5 - 17.5 sn : ciro
    static void Scene7(Graphics g, double t)
    {
        double u = t - 14.5;
        Watermark(g, 0.9);
        Text(g, "KOLTUK BOŞ KALMAZ,", 0, 84, White, 540, 300, scale: EOB(P(u, 0, 0.3)), alpha: P(u, 0, 0.1), maxW: 960);
        Text(g, "KASA DOLAR.", 0, 130, Gold, 540, 430, scale: EOB(P(u, 0.3, 0.35)), alpha: P(u, 0.3, 0.1), glow: 0.9, maxW: 960);

        double pe = EOC(P(u, 0.15, 0.4));
        float py0 = 570 + (float)((1 - pe) * 120);
        FillRR(g, A(Card, 0.95 * pe), 80, py0, 920, 830, 44);
        StrokeRR(g, A(Green, 0.5 * pe), 3, 80, py0, 920, 830, 44);
        Text(g, "Aylık Ciro", 2, 40, Gray, 140, py0 + 80, align: 0, alpha: pe);
        double v = 92400 * EOC(P(u, 0.4, 1.7));
        Text(g, Math.Round(v / 50) * 50 > 0 ? (Math.Round(v / 50) * 50).ToString("N0", TR) + " ₺" : "0 ₺", 0, 150, Green, 540, py0 + 230,
            alpha: pe, glow: 1.0, scale: 1 + 0.08 * Math.Exp(-(u - 2.1) * 10) * (u > 2.1 ? 1 : 0));
        double[] hs = { 0.35, 0.5, 0.42, 0.62, 0.58, 0.8, 1.0 };
        string[] days = { "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz" };
        float baseY = py0 + 720;
        for (int i = 0; i < 7; i++)
        {
            double bpp = EOC(P(u, 0.5 + i * 0.1, 0.55));
            float bh = (float)(hs[i] * 330 * bpp);
            float bx = 150 + i * 116;
            if (bh > 2)
            {
                using (var lg = new LinearGradientBrush(new PointF(0, baseY - 340), new PointF(0, baseY), i == 6 ? Gold2 : Color.FromArgb(52, 211, 153), i == 6 ? GoldDark : Color.FromArgb(6, 120, 85)))
                    FillRR(g, lg, bx, baseY - bh, 76, bh, 14);
            }
            Text(g, days[i], 2, 26, Gray, bx + 38, baseY + 40, alpha: pe);
        }
        double bdg = P(u, 2.1, 0.3);
        if (bdg > 0)
        {
            var st = g.Save();
            float bs = (float)EOB(bdg);
            g.TranslateTransform(800, py0 + 80); g.ScaleTransform(bs, bs);
            FillRR(g, Gold, -165, -38, 330, 76, 38);
            Text(g, "Bugün +4.650 ₺", 0, 32, Color.FromArgb(25, 18, 5), 0, 0, maxW: 300);
            g.Restore(st);
        }
        Text(g, "*örnek dükkan paneli", 3, 26, Color.FromArgb(110, 110, 125), 540, 1450, alpha: pe);
    }

    // 17.5 - 22 sn : CTA
    static void Scene8(Graphics g, double t, double pulse)
    {
        double u = t - 17.5;
        Crown(g, 540, 175, 0.22f, 0, P(u, 0, 0.3));
        Text(g, "VIP RANDEVU", 0, 44, Gold, 540, 260, alpha: P(u, 0, 0.3));
        Orb(g, 540, 500, 460, Gold, 0.35 * P(u, 0, 0.3));
        Text(g, "7 GÜN", 0, 240, Gold, 540, 500, scale: EOB(P(u, 0, 0.35)) * (1 + 0.035 * pulse), alpha: P(u, 0, 0.08), glow: 1.2, maxW: 960);
        Text(g, "ÜCRETSİZ DENE", 0, 116, White, 540, 690, scale: EOB(P(u, 0.25, 0.35)), alpha: P(u, 0.25, 0.1), maxW: 960);

        double bp = P(u, 0.5, 0.35);
        if (bp > 0)
        {
            var st = g.Save();
            float bs = (float)(EOB(bp) * (1 + 0.04 * pulse));
            g.TranslateTransform(540, 880); g.ScaleTransform(bs, bs);
            Orb(g, 0, 0, 480, Green, 0.35 + 0.2 * pulse);
            using (var lg = new LinearGradientBrush(new PointF(0, -85), new PointF(0, 85), Color.FromArgb(52, 225, 140), Color.FromArgb(8, 150, 95)))
                FillRR(g, lg, -400, -82, 800, 164, 82);
            StrokeRR(g, Color.FromArgb(160, 255, 255, 255), 4, -400, -82, 800, 164, 82);
            IconChat(g, -300, -6, 42, White, Color.FromArgb(16, 170, 110));
            Text(g, "WhatsApp'tan Yaz", 0, 58, White, -225, 0, align: 0, maxW: 580);
            // parlama
            double sh = ((u - 0.9) % 1.6) / 0.7;
            if (u > 0.9 && sh < 1)
            {
                using (var clip = RR(-400, -82, 800, 164, 82))
                {
                    var st2 = g.Save(); g.SetClip(clip, CombineMode.Intersect);
                    float bx = (float)(-520 + sh * 1100);
                    using (var b = new SolidBrush(Color.FromArgb(90, 255, 255, 255))) g.FillPolygon(b, new[] { new PointF(bx, -90), new PointF(bx + 80, -90), new PointF(bx + 20, 90), new PointF(bx - 60, 90) });
                    g.Restore(st2);
                }
            }
            g.Restore(st);
        }
        Text(g, "0535 581 30 39", 0, 100, White, 540, 1075, scale: EOB(P(u, 0.75, 0.35)), alpha: P(u, 0.75, 0.1), maxW: 900);
        double dp = EOC(P(u, 1.0, 0.4));
        using (var pen = new Pen(A(Gold, 0.5 * dp), 3)) g.DrawLine(pen, 540 - (float)(260 * dp), 1170, 540 + (float)(260 * dp), 1170);
        Text(g, "Kurulumu biz yapıyoruz · 10 dakikada hazır", 2, 40, Gray, 540, 1240, alpha: P(u, 1.0, 0.3), maxW: 940);
        Text(g, "viprandevusistemi.com.tr", 1, 50, Gold2, 540, 1330, alpha: P(u, 1.3, 0.3), maxW: 900);
        double ca = P(u, 1.7, 0.3);
        if (ca > 0)
        {
            float by = 1470 + (float)(Math.Abs(Math.Sin(u * 4)) * 22);
            for (int k = 0; k < 2; k++)
                using (var pen = new Pen(A(Gold, ca * (k == 0 ? 1 : 0.55)), 12))
                {
                    pen.StartCap = pen.EndCap = LineCap.Round; pen.LineJoin = LineJoin.Round;
                    float yy = by + k * 42;
                    g.DrawLines(pen, new[] { new PointF(500, yy), new PointF(540, yy + 32), new PointF(580, yy) });
                }
        }
    }

    // ---------------- KARE ----------------
    static readonly double[] Cuts = { 3, 6, 7, 8.5, 11.5, 14.5, 17.5 };

    public static void DrawFrame(Graphics g, double t)
    {
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.CompositingQuality = CompositingQuality.HighQuality;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        g.TextRenderingHint = TextRenderingHint.AntiAlias;

        double beat = (t * 2) % 1.0;
        double pulse = (t >= 7 ? 1.0 : 0.35) * Math.Exp(-beat * 5);
        DrawBg(g, t, pulse);

        double sh = 0;
        foreach (double s in new double[] { 3.8, 4.2, 4.6 }) if (t >= s) sh = Math.Max(sh, 22 * Math.Exp(-(t - s) * 14));
        if (t >= 6.35) sh = Math.Max(sh, 18 * Math.Exp(-(t - 6.35) * 14));
        if (t >= 7.0) sh = Math.Max(sh, 30 * Math.Exp(-(t - 7.0) * 10));
        if (t >= 17.5) sh = Math.Max(sh, 14 * Math.Exp(-(t - 17.5) * 12));
        float shx = (float)(sh * Math.Sin(t * 90)), shy = (float)(sh * Math.Cos(t * 77));

        double lastCut = -10;
        foreach (double c in Cuts) if (t >= c) lastCut = c;
        float pz = (float)(1 + 0.07 * (1 - EOC(P(t, lastCut, 0.3))));
        if (lastCut < 0) pz = 1;

        var st = g.Save();
        g.TranslateTransform(540 + shx, 960 + shy); g.ScaleTransform(pz, pz); g.TranslateTransform(-540, -960);
        if (t < 3) Scene1(g, t);
        else if (t < 6) Scene2(g, t);
        else if (t < 7) Scene3(g, t);
        else if (t < 8.5) Scene4(g, t);
        else if (t < 11.5) Scene5(g, t);
        else if (t < 14.5) Scene6(g, t);
        else if (t < 17.5) Scene7(g, t);
        else Scene8(g, t, pulse);
        g.Restore(st);

        // flaşlar
        double[] ft = { 3, 6, 7, 8.5, 11.5, 14.5, 17.5 };
        double[] fs = { 0.25, 0.5, 0.95, 0.2, 0.2, 0.2, 0.5 };
        for (int i = 0; i < ft.Length; i++)
        {
            double d = t - ft[i];
            if (d >= 0 && d < 0.5)
            {
                Color fc = i == 6 ? Gold2 : White;
                using (var b = new SolidBrush(A(fc, fs[i] * Math.Exp(-d * 11)))) g.FillRectangle(b, 0, 0, W, H);
            }
        }
        // alt koyulaştırma (Instagram arayüzü için okunabilirlik)
        using (var lg = new LinearGradientBrush(new PointF(0, 1640), new PointF(0, 1921), Color.FromArgb(0, 0, 0, 0), Color.FromArgb(150, 0, 0, 0)))
            g.FillRectangle(lg, 0, 1640, W, 280);
    }

    // ---------------- SES ----------------
    const int SR = 44100;
    static float[] L, R;
    static Random rnd;
    static double Nz() { return rnd.NextDouble() * 2 - 1; }
    static void Add(int i, double vl, double vr) { if (i >= 0 && i < L.Length) { L[i] += (float)vl; R[i] += (float)vr; } }
    static double Duck(double t) { return t < 7 ? 1 : 1 - 0.55 * Math.Exp(-(((t - 7) % 0.5)) * 9); }

    static void Kick(double t0, double amp)
    {
        int s = (int)(t0 * SR), len = (int)(0.45 * SR); double ph = 0;
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR;
            double f = 45 + 110 * Math.Exp(-tt * 28);
            ph += 2 * Math.PI * f / SR;
            double v = Math.Sin(ph) * Math.Exp(-tt * 7) * amp;
            if (tt < 0.004) v += Nz() * amp * 0.25 * (1 - tt / 0.004);
            Add(s + k, v, v);
        }
    }
    static void Clap(double t0, double amp)
    {
        int s = (int)(t0 * SR), len = (int)(0.3 * SR); double prev = 0, lp = 0;
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR;
            double nz = Nz(); double hp = nz - prev; prev = nz; lp += 0.5 * (hp - lp);
            double env = tt < 0.03 ? Math.Exp(-(tt % 0.01) * 250) : Math.Exp(-(tt - 0.03) * 18);
            double v = lp * env * amp * 0.6;
            Add(s + k, v * 0.9, v * 1.1);
        }
    }
    static void Hat(double t0, double amp, double pan)
    {
        int s = (int)(t0 * SR), len = (int)(0.07 * SR); double prev = 0;
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR; double nz = Nz(); double hp = nz - prev; prev = nz;
            double v = hp * Math.Exp(-tt * 70) * amp * 0.5;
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
            double env = Math.Min(1, tt / 0.006) * Math.Exp(-tt * 3) * Math.Min(1, (dur - tt) / 0.03);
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
            double a = 0.01 + 0.45 * x * x;
            lp += a * (Nz() - lp);
            ph += 2 * Math.PI * (200 + 1300 * x * x) / SR;
            double v = (lp * 0.9 + Math.Sin(ph) * 0.18) * amp * x * x;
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
        Tone(t0, 1.4, 42, amp * 0.8, 2.2, 0.005);
        int s = (int)(t0 * SR), len = (int)(2.2 * SR); double prev = 0;
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR; double nz = Nz(); double hp = nz - prev; prev = nz;
            double v = hp * Math.Exp(-tt * 3.2) * amp * 0.16;
            Add(s + k, v * (1 + 0.3 * Nz()), v * (1 + 0.3 * Nz()));
        }
    }
    static void Pop(double t0, double amp)
    {
        int s = (int)(t0 * SR), len = (int)(0.09 * SR); double ph = 0;
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR;
            ph += 2 * Math.PI * (350 + 900 * tt / 0.09) / SR;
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
        Tone(t0, 1.4, 1318.5, amp, 3.5, 0.003, 0, false, 0.002);
        Tone(t0, 1.4, 1975.5, amp * 0.6, 4.5, 0.003, 0, false, 0.002);
        Tone(t0 + 0.09, 1.2, 2637, amp * 0.35, 5, 0.003);
    }
    static void KaChing(double t0, double amp)
    {
        Click(t0, amp); Click(t0 + 0.06, amp * 0.8);
        Tone(t0 + 0.09, 1.3, 2093, amp * 0.7, 3.2, 0.002, -0.2);
        Tone(t0 + 0.09, 1.3, 2637, amp * 0.5, 3.6, 0.002, 0.2);
        Tone(t0 + 0.09, 1.3, 3136, amp * 0.4, 4.0, 0.002);
    }
    static void Ring(double t0, double t1, double amp)
    {
        int s = (int)(t0 * SR), len = (int)((t1 - t0) * SR);
        for (int k = 0; k < len; k++)
        {
            double tt = (double)k / SR;
            double cyc = tt % 1.0;
            if (cyc > 0.75) continue;
            double f = ((int)(tt * 24) % 2 == 0) ? 1320 : 1580;
            double env = Math.Min(1, cyc / 0.01) * Math.Min(1, (0.75 - cyc) / 0.02);
            double v = (Math.Sin(2 * Math.PI * f * tt) + 0.3 * Math.Sin(2 * Math.PI * f * 2 * tt)) * amp * env;
            Add(s + k, v, v);
        }
    }

    public static void MakeAudio(string path)
    {
        int n = (int)(SR * DUR);
        L = new float[n]; R = new float[n]; rnd = new Random(3);

        // --- Bölüm 1: telefon zili + gerilim
        Ring(0.05, 2.75, 0.07);
        for (double b = 0; b < 6.0; b += 0.5) Kick(b, b < 3 ? 0.35 : 0.5);
        for (double b = 0.25; b < 6.0; b += 0.5) Hat(b, 0.10, 0.3);
        foreach (double f in new double[] { 110, 130.81, 164.81 }) Tone(0, 6.2, f, 0.035, 0.05, 0.6, 0, false, 0.003);
        for (double b = 3.0; b < 6.0; b += 0.25) Bass(b, 0.22, 55, 0.12);
        Pop(0.15, 0.25); Pop(0.5, 0.25); Pop(0.85, 0.3);
        foreach (double s in new double[] { 3.8, 4.2, 4.6 }) { Kick(s, 0.9); Clap(s, 0.5); }
        Pop(3.0, 0.2); Pop(3.3, 0.25); Whoosh(4.85, 0.3, 0.25); Kick(5.0, 0.6);

        // --- Bölüm 2: build-up
        Riser(6.0, 1.0, 0.45);
        Kick(6.0, 0.8); Clap(6.0, 0.4); Kick(6.35, 0.9); Clap(6.35, 0.5);
        for (double b = 6.5; b < 7.0; b += 0.0625) Clap(b, 0.12 + 0.5 * (b - 6.5));

        // --- Bölüm 3: DROP ve groove
        Impact(7.0, 1.0);
        double[][] chords = {
            new double[] { 220, 261.63, 329.63 }, new double[] { 174.61, 220, 261.63 },
            new double[] { 261.63, 329.63, 392 }, new double[] { 196, 246.94, 293.66 } };
        double[] roots = { 55, 43.65, 65.41, 49.0 };
        int[] bassPat = { 1, 1, 2, 1, 1, 2, 1, 2 };
        int[] arp = { 0, 1, 2, 1, 0, 2, 1, 2 };
        double end = 21.5;
        for (double bar = 7.0; bar < end; bar += 2.0)
        {
            int ci = (int)Math.Round((bar - 7.0) / 2.0) % 4;
            foreach (double f in chords[ci]) Tone(bar, 2.0, f, 0.03, 0.2, 0.25, 0, true, 0.004);
            for (int e = 0; e < 8; e++)
            {
                double tt = bar + e * 0.25;
                if (tt >= end) break;
                Bass(tt, 0.23, roots[ci] * bassPat[e], 0.16);
                if (tt >= 8.5) Tone(tt, 0.24, chords[ci][arp[e]] * 2, 0.045, 11, 0.002, e % 2 == 0 ? -0.35 : 0.35);
            }
        }
        for (double b = 7.0; b < end; b += 0.5) Kick(b, b == 7.0 ? 0 : 0.8);
        for (double b = 7.5; b < end; b += 1.0) Clap(b, 0.38);
        for (double b = 7.25; b < end; b += 0.5) Hat(b, 0.13, 0.25);
        for (double b = 7.125; b < end; b += 0.25) Hat(b, 0.05, -0.25);

        // efektler
        Whoosh(8.35, 0.35, 0.35);
        Click(9.7, 0.4); Click(10.2, 0.4);
        Ding(10.4, 0.22);
        Pop(10.8, 0.3);
        Whoosh(11.35, 0.3, 0.25);
        foreach (double s in new double[] { 12.0, 12.5, 13.0, 13.5 }) { Whoosh(s - 0.1, 0.3, 0.28); Pop(s + 0.15, 0.22); }
        Pop(14.0, 0.2);
        Whoosh(14.35, 0.3, 0.25);
        KaChing(16.6, 0.3);
        Riser(16.5, 1.0, 0.25);
        Impact(17.5, 0.7);
        Pop(17.75, 0.25); Pop(18.0, 0.25); Pop(18.25, 0.25);
        Ding(21.0, 0.12);

        // master
        double peak = 0;
        for (int i = 0; i < n; i++)
        {
            double tt = (double)i / SR;
            double fade = tt > 21.0 ? Math.Max(0, (DUR - tt) / 1.0) : 1;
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
