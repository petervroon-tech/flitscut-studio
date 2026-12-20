# FlitsCut Studio ⚡

Een snelle, lokale browser video-editor (WebGL2 + Web Audio API) speciaal voor **flitsende beelden** en **ruisonderdrukking** — werkt op desktop, **iPad** en **iPhone** via GitHub Pages.

## Functies
- **Beeld Ruisonderdrukking (WebGL2 GPU)**: Ruimtelijke Bilateral Denoise, Temporele Denoise en Detailherstel/Verscherping.
- **Audio Ruisonderdrukking (Web Audio)**: High-pass (brom/wind), Low-pass (sis/ruis), dynamische Noise Gate en stem-compressie.
- **Flitsende Beelden**: Flits-burst, Zoom Punch, RGB Split/Glitch, Camera Shake, Kleur Pop & Neon Gloed, met Auto-BPM of Audio Peak-detectie.
- **iPad & iPhone Ready**: Touch-ondersteuning, responsieve lay-out, PWA ("Zet op beginscherm") en MP4-export voor Safari.

## Publiceren op GitHub Pages
1. Maak een nieuwe repository aan op GitHub (bijv. `flitscut-studio`).
2. Push deze map naar `main`:
   ```bash
   git remote add origin https://github.com/<JOUW-GEBRUIKERSNAAM>/flitscut-studio.git
   git push -u origin main
   ```
3. Ga op GitHub naar **Settings → Pages** en kies bij **Source**: **GitHub Actions**.
4. Open daarna `https://<JOUW-GEBRUIKERSNAAM>.github.io/flitscut-studio/` in Safari op je iPad of iPhone (en kies eventueel *Deel → Zet op beginscherm*).
