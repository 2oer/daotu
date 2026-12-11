"""把 web/ 前端与 standalone/ 本地后端合成一个可离线直接打开的单文件 HTML。

产物：d:/MyWork2/daotu.html（手机浏览器可直接打开即玩，无需服务器）。
"""
import os

BASE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(BASE, "web")
STANDALONE = os.path.join(BASE, "standalone")
OUT = os.path.join(BASE, "daotu.html")

# 后端脚本加载顺序（有依赖关系，不可打乱）
BACKEND = [
    "rng.js",
    "models.js",
    "catalog.js",
    "damage.js",
    "enemy.js",
    "professions.js",
    "engine.js",
    "runstate.js",
    "api.js",
]

BRIDGE = """
<script>
/* 离线桥接：把前端 api() 指向浏览器内的本地后端，不再走网络。 */
(function () {
  window.api = async function localApi(path, method, body) {
    var res = DT.api.handle(method || "GET", path, body || {});
    var payload = res[1];
    if (!payload.ok) throw new Error((payload.error && payload.error.message) || "请求失败");
    return payload.data;
  };
})();
</script>
"""

# 仅用于移动端单文件产物的轻度适配，不影响 web/ 原样式
MOBILE_CSS = """
/* ---------- 移动端适配 ---------- */
html { -webkit-text-size-adjust: 100%; }
body { -webkit-tap-highlight-color: transparent; overscroll-behavior-y: contain; }
#topbar { padding-top: calc(10px + env(safe-area-inset-top)); }
#app { padding-bottom: calc(60px + env(safe-area-inset-bottom)); }
@media (max-width: 420px) {
  #app { padding-left: 12px; padding-right: 12px; }
  h1.logo { font-size: 38px; letter-spacing: 10px; }
  .grid { gap: 8px; }
}
"""


def read(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def safe_js(code):
    # 防止内联脚本被 </script> 提前截断
    return code.replace("</script", "<\\/script")


def main():
    html = read(os.path.join(WEB, "index.html"))
    css = read(os.path.join(WEB, "style.css"))
    app_js = read(os.path.join(WEB, "app.js"))

    html = html.replace(
        '<link rel="stylesheet" href="/style.css">',
        "<style>\n" + css + MOBILE_CSS + "\n</style>",
    )

    # 移动端适配的附加 meta
    extra_meta = (
        '<meta name="apple-mobile-web-app-capable" content="yes">\n'
        '<meta name="mobile-web-app-capable" content="yes">\n'
        '<meta name="theme-color" content="#f5f1e8">\n'
        '<meta name="format-detection" content="telephone=no">'
    )
    html = html.replace(
        '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">',
        '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">\n' + extra_meta,
    )

    parts = ["<script>"]
    for name in BACKEND:
        parts.append(f"/* ==== {name} ==== */")
        parts.append(safe_js(read(os.path.join(STANDALONE, name))))
    parts.append("</script>")
    parts.append("<script>")
    parts.append(safe_js(app_js))
    parts.append("</script>")
    parts.append(BRIDGE)

    html = html.replace('<script src="/app.js"></script>', "\n".join(parts))

    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)

    size = os.path.getsize(OUT)
    print(f"已生成 {OUT}（{size / 1024:.1f} KB）")


if __name__ == "__main__":
    main()
