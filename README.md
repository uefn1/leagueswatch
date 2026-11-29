# leagueswatch

世界の国・地域別サッカーリーグ一覧。データはすべて `countries/*.json` から読み込み、`index.html` / `index.js` / `index.css` で表示します。

## 収録数（2026-11-29 時点）

| 項目 | 数 |
|------|----|
| **国・協会** | **211**（`countries/index.json`） |
| **男子リーグ**（末端エントリ） | **986** |
| **女子リーグ**（末端エントリ） | **126** |
| **リーグ合計** | **1,112** |
| うち `major: true` | 488 |
| 男子グループ（プルダウン親） | 417 |
| 女子グループ | 94 |
| 女子データありの国 | 84 |

※「末端エントリ」はグループ内の子リーグ・カップなど、画面上の1行に相当する項目です。親グループ自体は含みません。

## 機能

- **男子 / 女子タブ** … 女子は `womenLeagues` を別タブで表示
- **G Tier / N Tier** … グループ内の序列をバッジ表示
- **親グループのプルダウン** … `group: true` + `children` で階層表示
- **主要リーグ** … `major: true` で強調
- **検索・フィルタ** … 国名・リーグ名検索、主要のみ、G/N Tier 絞り込み

## ティア定義

| 種別 | フィールド | 意味 |
|------|------------|------|
| **G Tier** | `gTier` (数値) | 親グループ内の階層（1=最上位） |
| **N Tier** | `nTier: true` | グループ内に明確な上下がない |

※ 旧フィールド `tier` は廃止済みです。

## 収録範囲

| 連盟 | 内容 |
|------|------|
| **UEFA** | 欧州全協会。五大リーグは下位・地域・カップ・ユースまで詳細 |
| **AFC** | 日・韓・中・中東・東南アジア・中央アジア・オセアニア一部 |
| **CAF** | アフリカ主要〜中堅国（下位・カップ含む） |
| **CONMEBOL** | 南米10カ国（州選手権・地域・ユース含む） |
| **CONCACAF** | 米・加・墨・中米・カリブ |
| **OFC** | NZ・フィジー・PNG など |

主要国では次も収録しています。

- **地域リーグ** … 日本の都道府県、ドイツ Oberliga、英 Step 5、ブラジル州選手権、スペイン Preferente など
- **ユース・年齢制限** … U-13〜U-21、高校・大学、アカデミー系（年代別グループ）

## ディレクトリ

```
footleagues/
├── index.html          # UI（男子/女子タブ・検索）
├── index.js            # JSON 読込・描画
├── index.css           # スタイル
├── countries/
│   ├── index.json      # 国一覧（code / 国名・旗）… 211件
│   ├── japan.json      # 各国データ
│   ├── brazil.json
│   └── …
└── README.md
```

## JSON 形式

```json
{
  "country": "日本",
  "flag": "🇯🇵",
  "leagues": [
    {
      "name": "Jリーグ",
      "group": true,
      "children": [
        { "name": "J1リーグ", "gTier": 1, "teams": 20, "major": true },
        { "name": "J2リーグ", "gTier": 2, "teams": 20, "major": false }
      ]
    },
    {
      "name": "ユース・年齢制限",
      "group": true,
      "children": [
        { "name": "高円宮杯 JFA U-18サッカープレミアリーグ", "gTier": 1, "teams": 24, "major": true },
        { "name": "全国高校サッカー選手権大会", "nTier": true, "teams": 48, "major": true }
      ]
    }
  ],
  "womenLeagues": [
    {
      "name": "WE / なでしこ",
      "group": true,
      "children": [
        { "name": "WEリーグ", "gTier": 1, "teams": 12, "major": true }
      ]
    }
  ]
}
```

### フィールド

| キー | 説明 |
|------|------|
| `country` / `flag` | 表示名と国旗 |
| `leagues` | 男子リーグ（グループ or 単体） |
| `womenLeagues` | 女子リーグ（任意。無い国は女子タブに出ない） |
| `group` + `children` | 親グループと子リーグ |
| `gTier` | グループ内ティア（数値） |
| `nTier` | 序列なし（`true`） |
| `major` | 主要リーグフラグ |
| `teams` | おおよそのクラブ数 |

## 国の追加手順

1. `countries/{code}.json` を作成（上記スキーマ）
2. `countries/index.json` に `{ "code": "…", "ja": "…", "flag": "…" }` を追加
3. ローカル HTTP サーバーで `index.html` を開く

```bash
npx serve .
# または
python -m http.server 8080
```

> ファイルを直接開く（`file://`）と CORS で JSON が読めません。必ず HTTP 経由で開いてください。

## 注意

- チーム数・リーグ名は概算・通称を含むことがあります
- 小規模協会は1部中心の簡略データです
- 女子・ユースは主要国中心です
- `womenLeagues` 未設定の国は女子タブに表示されません
- 上記の収録数は全 `countries/*.json` を集計した値です（更新時に再集計してください）
