# i4ware® Job Seekers Autopilot AI — Haastatteluavustaja & LiveAvatar

Windows 11 -työpöytäsovellus (Electron + TypeScript), Chrome/Edge-selainlaajennus ja WordPress-taustapalvelu reaaliaikaiseen työhaastattelujen avustamiseen **Google Meetissä** ja **Microsoft Teamsissa**.

---

## Arkkitehtuuri ja osat

Järjestelmä koostuu kolmesta yhdessä toimivasta komponentista:

1. **Windows 11 Desktop App (`apps/interview-assistant-desktop`)**
   - Kuuntelee haastattelua taustalla (Windows WASAPI -järjestelmä-ääni, mikrofoni tai selainlaajennuksen välilehtiääni).
   - Litteroi puheen automaattisesti OpenAI Whisperillä ja muodostaa faktapohjaiset vastausehdotukset (Työnhakija- ja HR Advisor -tilat).
   - Renderöi **LiveAvatarin** (digitaalinen hahmo tai oma profiilikuva) reaaliaikaisella ääneen sidotulla huulisynkalla.
   - Reitittää OpenAI TTS -puheen suoraan Google Meetiin / MS Teams Webiin selainlaajennuksen kautta tai MS Teams Desktopiin virtuaalikaapelin (VB-Audio Virtual Cable) kautta.
   - Tarjoaa paikallisen loopback-palvelimen (`127.0.0.1:41793`) ja globaalit Windows-pikanäppäimet.

2. **Chrome / Edge -selainlaajennus (`apps/meeting-assistant-extension`, Manifest V3)**
   - Injektoi `MAIN`-maailman mediasillan (`page-bridge.js`) osoitteisiin `meet.google.com`, `teams.microsoft.com` ja `teams.live.com`.
   - Näyttää **AI Avatarin suoraan kokouksen kameraruudussa** ilman OBS Studiota.
   - Syöttää **AI Avatarin TTS-puheen suoraan kokouksen mikrofoniraitaan**, jolloin muut osallistujat kuulevat puheen.
   - Näyttää siirrettävän kelluvan ohjauspaneelin, jossa on kameran/puheen kytkimet, AI-vastauksen esikatselu ja yhden klikkauksen **🔊 Puhu nyt** / **⏹ Stop** -painikkeet.
   - Kaappaa välilehden äänen (`chrome.tabCapture` + offscreen VAD) ja live-tekstitykset.

3. **WordPress REST API -taustapalvelu (`wp-content/plugins/ai-cv-tailor`)**
   - Säilyttää kaikki API-avaimet (OpenAI, Gemini, LiveAvatar) turvallisesti palvelinpuolella.
   - Tarjoaa SHA-256-laiteparituksen, taustapaketin (hakemus, CV-faktat, vahvistetut projektit) sekä tekoäly-, Whisper- ja TTS-rajapinnat.

---

## Vaatimukset

- **Windows 11** (WASAPI-järjestelmä-äänen taustakaappaus)
- **Node.js 18+** ja **npm**
- **XAMPP** (Apache + MySQL) paikalliselle WordPress-instanssille (`http://localhost/mattikiviharju`)
- **OpenAI API -avain** asetettuna WordPressissä (`wp-admin → AI CV Tailor → Asetukset`)
- **Google Chrome** tai **Microsoft Edge** (Meet & Teams Web -käyttöön)
- *(Valinnainen MS Teams Desktop -sovellukselle)* **OBS Studio** (Virtual Camera) ja **VB-Audio Virtual Cable**

---

## Asennus ja käynnistys

### 1. Käynnistä WordPress-taustapalvelu
Käynnistä XAMPP:ssa **Apache** ja **MySQL** ja varmista, että OpenAI API -avain on tallennettu WordPressin hallinnassa:
- `http://localhost/mattikiviharju/wp-admin/admin.php?page=ai-cv-tailor-settings`

### 2. Asenna / päivitä selainlaajennus (Google Meet & MS Teams Web)
1. Avaa selaimessa `chrome://extensions` (Chrome) tai `edge://extensions` (Edge).
2. Ota käyttöön **Developer mode (Kehittäjätila)**.
3. Valitse **Load unpacked (Lataa pakkaamaton)** ja osoita kansio:
   ```text
   c:\Users\matti\git\mattikiviharju\apps\meeting-assistant-extension
   ```
   *(Jos laajennus on jo asennettu, paina päivityksen jälkeen **Reload 🔄**.)*
4. Lataa auki oleva Google Meet- tai MS Teams Web -välilehti uudelleen (`F5`).

### 3. Käynnistä työpöytäsovellus
```powershell
cd c:\Users\matti\git\mattikiviharju\apps\interview-assistant-desktop
npm install
npm start
```

Saatavilla olevat npm-skriptit:
- `npm start` — kääntää TypeScriptin (`tsc`) ja käynnistää Electron-sovelluksen.
- `npm run build` — kääntää TypeScript-lähdekoodit `dist/`-kansioon.
- `npm run watch` — kääntää muutokset automaattisesti kehityksen aikana.

### 4. Parita laite WordPressin kanssa (ensimmäisellä kerralla)
1. Avaa WordPress-hallinnassa **AI CV Tailor → Haastatteluavustaja**.
2. Klikkaa **Luo uusi 6-merkkinen parituskoodi**.
3. Avaa työpöytäsovelluksessa **⚙️ Asetukset**, syötä WordPressin osoite ja parituskoodi, ja klikkaa **Yhdistä ja parita**.

---

## Käyttöohje haastattelun aikana

### Haastattelun kuuntelu taustalla
Valitse kuuntelulähde yläpalkista ja paina **▶ Aloita kuuntelu** (tai `Ctrl+Shift+L`):

| Kuuntelulähde | Milloin käyttää | Toimintatapa |
| :--- | :--- | :--- |
| **🖥 Järjestelmä-ääni (Teams/Meet taustalla)** *(suositus)* | MS Teams Desktop, MS Teams Web, Google Meet, Zoom | Kaappaa kaiken Windowsin toistaman kokousäänen WASAPI-loopbackilla taustalla (`backgroundThrottling: false`), tunnistaa puheenvuorot VAD:lla ja litteroi Whisperillä. |
| **🎤 Oma mikrofoni (Whisper)** | Testaus tai tilahaastattelu | Kaappaa oman mikrofonin ja litteroi Whisperillä. |
| **🌐 Selainlaajennus (Tab Audio + Tekstitys)** | Google Meet / MS Teams Web | Käyttää välilehden ääntä (`tabCapture` + VAD) sekä kokouksen live-tekstityksiä. |

> **Kaikusuoja (Echo Shield):** Kun AI Avatar puhuu, VAD-kuuntelu ja transkriptio keskeytetään automaattisesti (sekä 800 ms jälkiviive), jotta avatarin oma ääni ei koskaan päädy uudeksi kysymykseksi.

### Puheoikeustilat (helppo puheohjaus)
Voit valita kolmesta puhetilasta suoraan **Puheenvuoro & Ääniohjaus** -kortista:
- **⚡ Pikatila (1-klikkaus, oletus):** Ei vaadi ylimääräisiä uudelleenhyväksyntöjä muokkausten jälkeen. Yksi painallus (**🔊 Puhu kokoukseen**), pikanäppäin `Ctrl+Shift+Space` tai Meet/Teams-kelluvan paneelin **🔊 Puhu nyt** käynnistää puheen heti.
- **🤖 Automaattipuhe (Autopilot):** Kun AI on muodostanut vastauksen, sovellus aloittaa lyhyen peruutettavan laskurin (0–3,5 s, säädettävissä **⚙️ Asetuksista**) ja puhuu vastauksen automaattisesti kokoukseen.
- **🔒 Manuaalinen:** Vaatii nimenomaisen hyväksynnän jokaiselle puheenvuorolle; tekstin muokkaus mitätöi hyväksynnän.

### Globaalit Windows-pikanäppäimet
Pikanäppäimet toimivat suoraan MS Teamsin ja Google Meetin päältä ilman ikkunan vaihtoa:

| Pikanäppäin | Toiminto |
| :--- | :--- |
| `Ctrl + Shift + Space` | Puhu luonnosteltu vastaus kokoukseen |
| `Ctrl + Shift + X` | Lopeta puhe välittömästi (hätäpysäytys) |
| `Ctrl + Shift + L` | Käynnistä / pysäytä taustakuuntelu |

---

## AI Avatarin ja puheen reititys kokoukseen

### Vaihtoehto A: Google Meet & MS Teams Web (Suora injektio — suositus)
1. Varmista, että selainlaajennus on ladattu ja kelluvassa paneelissa näkyy **Yhdistetty appiin**.
2. Pidä kelluvassa paneelissa päällä:
   - **👤 Avatar-kamera: ON** → kameraruudussasi näkyy LiveAvatar (tai oma profiilikuvasi, jonka voit valita desktop-sovelluksen **📷 Kuva** -napista).
   - **🔊 Puhe kokoukseen: ON** → avatarin OpenAI TTS -puhe syötetään suoraan kokouksen mikrofoniraitaan.
3. Varmista, että kamera ja mikrofoni on sallittu Meetissä/Teamsissa (mikrofonin tulee olla avoinna, kun avatar puhuu).

### Vaihtoehto B: MS Teams Desktop (Windows-työpöytäohjelma)
1. **Kuva:** Klikkaa **📺 Jaettava Avatar** avataksesi puhtaan `avatar-popout.html`-ikkunan (ei sisällä yksityisiä ohjeita). Syötä ikkuna **OBS Studio → Start Virtual Camera** -lähteeksi ja valitse Teamsissa kameraksi *OBS Virtual Camera*.
2. **Ääni:** Asenna [VB-Audio Virtual Cable](https://vb-audio.com/Cable/). Avaa sovelluksessa **⚙️ Asetukset** ja valitse kokouksen puhe-ulostulolaitteeksi `CABLE Input (VB-Audio Virtual Cable)`. Valitse MS Teamsin ääniasetuksissa mikrofoniksi `CABLE Output (VB-Audio Virtual Cable)`.
   - Voit pitää päällä asetuksen *Toista avatarin puhe myös omiin kuulokkeisiin*, jotta kuulet itse puheen samanaikaisesti.

---

## WordPress REST API -päätepisteet

Kaikki päätepisteet sijaitsevat polussa `/wp-json/ai-cv-tailor/v1` ja käyttävät Bearer / `X-Device-Token` -tunnistautumista (paitsi `/interview/pair`):

| Metodi | Päätepiste | Kuvaus |
| :--- | :--- | :--- |
| `POST` | `/interview/pair` | Parittaa työpöytäsovelluksen 6-merkkisellä kertakäyttökoodilla |
| `GET` / `POST` | `/interview/preparation` | Hakee tai tallentaa aktiivisen haastattelun taustapaketin |
| `POST` | `/interview/suggest-answer` | Muodostaa strukturoidun AI-vastauksen ja puheenvuoroluonnoksen |
| `POST` | `/interview/transcribe` | Litteroi äänileikkeen (base64 WebM/Opus) OpenAI Whisperillä (`whisper-1`) |
| `POST` | `/interview/tts` | Syntetisoi puheenvuoron MP3-ääneksi OpenAI TTS:llä (`tts-1`) |
| `POST` | `/interview/save-transcript` | Tallentaa litteroinnin vain käyttäjän nimenomaisella suostumuksella |

---

## Kansiorakenne

```text
apps/
├── MEETING_INTEGRATIONS_GUIDE.md       # Yksityiskohtainen integraatio- ja pilvibottiarkkitehtuuri
├── interview-assistant-desktop/
│   ├── README.md                       # Tämä dokumentaatio
│   ├── package.json                    # Riippuvuudet ja skriptit (Electron 40, TypeScript, ws)
│   ├── .env.example                    # Ympäristömuuttujien mallitiedosto
│   └── src/
│       ├── main.ts                     # Electron pääprosessi, WASAPI-loopback, WS-palvelin, pikanäppäimet
│       ├── preload.ts                  # Turvallinen contextBridge IPC-rajapinta
│       ├── renderer.ts                 # UI-logiikka, VAD-kuuntelu, Whisper, TTS-reititys, LiveAvatar-renderöinti
│       ├── index.html                  # Pääkäyttöliittymä ja asetusmodaali
│       ├── avatar-popout.html          # Jaettava LiveAvatar-ikkuna (OBS / Teams Desktop)
│       ├── styles.css                  # Tyylit
│       └── types.ts                    # TypeScript-tyypit
└── meeting-assistant-extension/
    ├── manifest.json                   # Manifest V3 (MAIN + ISOLATED content scripts)
    ├── page-bridge.js                  # MAIN-maailman virtuaalikamera & mikrofonimiksaus (Meet & Teams Web)
    ├── content.js / content.css        # Kelluva ohjauspaneeli, 1-klikkauksen puhe ja live-tekstitysten seuranta
    ├── background.js                   # Automaattisesti uudelleenyhdistävä WebSocket & viestivälitys
    ├── offscreen.html / offscreen.js   # Välilehden äänen kaappaus + VAD-leikkeet
    └── popup.html / popup.js           # Laajennuksen pikavalikko
```

---

## Vianmääritys

- **Laajennus ei yhdistä sovellukseen:** Varmista, että desktop-sovellus on käynnissä (`127.0.0.1:41793`) ja lataa Meet/Teams-sivu uudelleen (`F5`).
- **AI Avatar ei näy Meetissä/Teamsissa:** Varmista, että laajennus on päivitetty (`Reload 🔄` kohdassa `chrome://extensions`), sivu on ladattu uudelleen ennen kokoukseen liittymistä ja kelluvassa paneelissa on **👤 Avatar-kamera: ON**.
- **Muut eivät kuule avatarin puhetta:**
  - *Meet/Teams Web:* Tarkista, että mikrofonisi ei ole mykistetty kokouksessa ja **🔊 Puhe kokoukseen: ON** on päällä.
  - *Teams Desktop:* Tarkista, että **⚙️ Asetuksissa** ulostulona on `CABLE Input` ja Teamsin mikrofonina `CABLE Output`.
- **Taustakuuntelu ei tunnista puhetta:** Tarkista VU-äänitasomittarista liikkuuko palkki haastattelijan puhuessa, ja varmista että XAMPP on päällä ja OpenAI API -avain on tallennettu WordPressin asetuksiin.
- **DevTools-konsoli:** Paina työpöytäsovelluksessa `F12` tai `Ctrl+Shift+I`.
