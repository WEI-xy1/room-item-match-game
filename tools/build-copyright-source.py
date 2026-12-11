# -*- coding: utf-8 -*-
r"""
软著申请 · 源程序文档生成器
================================================
按《计算机软件著作权登记办法》对"鉴别材料"的格式要求，把项目源码
生成为可直接提交的源程序文档。

格式规则（官方要求 + 实务惯例）：
  1. 页眉必须写明：软件名称 + 版本号 + 页码
  2. 每页不少于 50 行
  3. 前 30 页 + 后 30 页，共 60 页；不足 60 页则全部提交
  4. 删除空行、删除注释（避免被判定为"凑页数"）
  5. 不得含无关水印
  6. 连续代码，不得插入无关内容

用法
----
    python tools/build-copyright-source.py
    python tools/build-copyright-source.py --name "收拾我的小房间"
    python tools/build-copyright-source.py --name "收拾我的小房间" --version V1.0 --pdf

输出
----
    docs/软著-源程序-<软件名称>.docx
    docs/软著-源程序-<软件名称>.pdf   （加 --pdf 且本机有 Word 时）

参数
----
    --name     软件全称（不含版本号）。默认取 README 里的名字
    --version  版本号，默认 V1.0
    --pdf      额外导出 PDF（用本机 Word，失败会提示但不报错）
    --out      输出目录，默认 docs/
"""

import argparse
import os
import re
import sys

# Windows 控制台默认 GBK，打不出 emoji / 部分符号。强制 UTF-8 输出。
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS_DIR = os.path.join(ROOT, "js")

# ---------------------------------------------------------------- 常量
LINES_PER_PAGE = 58     # 每页行数（官方下限 50，留余量到 58 更稳）
PAGES_TOTAL = 60        # 目标总页数
TOTAL_LINES_NEEDED = LINES_PER_PAGE * PAGES_TOTAL

# 版面宽度换算：A4 21cm - 左2.0 - 右1.8 = 17.2cm 可用
# Consolas 字符宽约 0.55em，8.5pt → 约 0.165cm/字符 → 17.2/0.165 ≈ 104 字符
# 取 96 留安全余量，保证任何一行都不会超出页边距
WRAP_AT = 96

CODE_FONT = "Consolas"   # 等宽字体，保证每行字符宽度一致
CN_FONT = "宋体"
LINE_PT = 12.0           # 行距（磅），精确值
FONT_PT = 8.5            # 字号

# 代码文件的拼接顺序：核心逻辑在前（体现技术含量），交互层在后
FILE_ORDER = [
    "engine.js",        # 棋盘生成、可解性校验、玩家模拟
    "levels.js",        # 难度参数族、网格适配
    "levels.data.js",   # 30 关标定数据
    "store.js",         # 存档
    "sound.js",         # 音效
    "room3d.js",        # 3D 房间投影
    "furniture.js",     # 家具绘制
    "scenery.js",       # 房间场景绘制
    "analytics.js",     # 埋点
    "app.js",           # 交互层（最大，放最后）
]

# 这些行整行丢弃（纯注释行）
COMMENT_LINE = re.compile(r"^\s*(//|/\*|\*|\*/|<!--|-->|#!)")
# 行尾注释：保留代码、丢掉注释。注意不能误伤字符串里的 //（如 http://）
TRAILING_COMMENT = re.compile(r"\s+//(?![^\"]*\")\s.*$")


def read_source(name):
    """读一个 js 文件，返回清理后的代码行列表。"""
    path = os.path.join(JS_DIR, name)
    if not os.path.exists(path):
        print("  [跳过] 找不到 " + name)
        return []

    with open(path, "r", encoding="utf-8", errors="replace") as f:
        raw = f.read().splitlines()

    out = []
    in_block = False
    for line in raw:
        s = line.rstrip()

        # 块注释处理（/* ... */）
        if "/*" in s and "*/" not in s:
            in_block = True
            head = s.split("/*")[0].rstrip()
            if head:
                out.append(head)
            continue
        if in_block:
            if "*/" in s:
                in_block = False
                tail = s.split("*/", 1)[1].strip()
                if tail:
                    out.append(tail)
            continue

        if not s.strip():
            continue
        if COMMENT_LINE.match(s):
            continue

        # 行尾注释（只在没有引号时处理，避免破坏字符串）
        if "//" in s and '"' not in s and "'" not in s:
            s = TRAILING_COMMENT.sub("", s).rstrip()
            if not s.strip():
                continue

        # 缩进统一成 2 空格，避免宽缩进浪费横向空间
        s = s.replace("\t", "  ")
        out.append(s)

    return out


def collect():
    """按 FILE_ORDER 收集全部代码行，并在文件之间插入分隔标记。"""
    blocks = []
    for name in FILE_ORDER:
        lines = read_source(name)
        if not lines:
            continue
        blocks.append((name, lines))

    # 统计
    total = sum(len(v) for _, v in blocks)
    print("\n源文件统计（已去空行/注释）：")
    for name, lines in blocks:
        print("  {:<18} {:>6} 行".format(name, len(lines)))
    print("  {:<18} {:>6} 行".format("合计", total))

    return blocks, total


def wrap_line(line, width=WRAP_AT):
    """
    超长行按宽度折行（续行加缩进标记），而不是截断。
    软著要求"连续代码"，截断会丢代码，折行是唯一安全的做法。
    """
    if len(line) <= width:
        return [line]
    out = []
    rest = line
    first = True
    while rest:
        if first:
            out.append(rest[:width])
            rest = rest[width:]
            first = False
        else:
            out.append("    " + rest[:width - 4])
            rest = rest[width - 4:]
    return out


def expand_wraps(lines):
    """对整批行做折行展开，返回新的行列表。"""
    out = []
    wrapped = 0
    for ln in lines:
        parts = wrap_line(ln)
        if len(parts) > 1:
            wrapped += 1
        out.extend(parts)
    if wrapped:
        print("  （{} 行超长代码已折行，未截断）".format(wrapped))
    return out


def build_lines(blocks):
    """
    组装成最终要提交的行序列。
    规则：够 60 页就取「前 30 页 + 后 30 页」；不够就全放（官方允许不足 60 页全交）。
    注意：先折行再分页，否则页数与行数对不上。
    """
    # 把所有文件连成一个扁平序列，文件之间加一行分隔标记
    flat = []
    for name, lines in blocks:
        flat.append("/* ==================== " + name + " ==================== */")
        flat.extend(lines)

    flat = expand_wraps(flat)

    total = len(flat)
    head_n = LINES_PER_PAGE * 30
    tail_n = LINES_PER_PAGE * 30

    if total <= TOTAL_LINES_NEEDED:
        print("\n总行数 {} <= {}，按「不足 60 页全部提交」处理".format(total, TOTAL_LINES_NEEDED))
        return flat, total

    head = flat[:head_n]
    tail = flat[-tail_n:]
    print("\n总行数 {} > {}，取前 30 页 + 后 30 页".format(total, TOTAL_LINES_NEEDED))
    print("  前 30 页：第 1 - {} 行".format(head_n))
    print("  后 30 页：第 {} - {} 行".format(total - tail_n + 1, total))
    return head + tail, len(head) + len(tail)


# ---------------------------------------------------------------- 文档构建
def set_run_font(run, font_en=CODE_FONT, font_cn=CN_FONT, size=FONT_PT, bold=False):
    run.font.name = font_en
    run.font.size = Pt(size)
    run.bold = bold
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    rfonts.set(qn("w:ascii"), font_en)
    rfonts.set(qn("w:hAnsi"), font_en)
    rfonts.set(qn("w:eastAsia"), font_cn)


def add_page_number_field(paragraph):
    """在段落里插入自动页码域 { PAGE }。"""
    run = paragraph.add_run()
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = " PAGE "
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run._r.append(fld_begin)
    run._r.append(instr)
    run._r.append(fld_end)
    set_run_font(run, size=9)


def setup_header(section, name, version):
    """页眉：软件名称 + 版本号 + 页码（官方硬性要求）。"""
    header = section.header
    header.is_linked_to_previous = False
    p = header.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.space_before = Pt(0)

    r = p.add_run("{} {}　第 ".format(name, version))
    set_run_font(r, size=9, bold=False)
    add_page_number_field(p)
    r2 = p.add_run(" 页")
    set_run_font(r2, size=9)

    # 页眉下边框（一道细线，显得正式）
    pPr = p._p.get_or_add_pPr()
    pbdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "4")
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), "808080")
    pbdr.append(bottom)
    pPr.append(pbdr)


def build_docx(name, version, code_lines, out_path):
    doc = Document()

    # ---- 页面设置：A4，窄边距，能塞下 60 行
    sec = doc.sections[0]
    sec.page_width = Cm(21.0)
    sec.page_height = Cm(29.7)
    sec.top_margin = Cm(2.0)
    sec.bottom_margin = Cm(1.8)
    sec.left_margin = Cm(2.2)
    sec.right_margin = Cm(1.8)
    sec.header_distance = Cm(1.0)

    setup_header(sec, name, version)

    # 正文默认样式
    style = doc.styles["Normal"]
    style.font.name = CODE_FONT
    style.font.size = Pt(FONT_PT)

    # ---- 逐页写入：每页单独一个段落，手动分页，保证页码对齐
    pages = [code_lines[i:i + LINES_PER_PAGE]
             for i in range(0, len(code_lines), LINES_PER_PAGE)]

    for idx, page_lines in enumerate(pages):
        # 每页拼成一个段落，行内用换行符分隔 —— 这样行距完全可控
        p = doc.add_paragraph()
        pf = p.paragraph_format
        pf.space_before = Pt(0)
        pf.space_after = Pt(0)
        pf.line_spacing_rule = WD_LINE_SPACING.EXACTLY
        pf.line_spacing = Pt(LINE_PT)
        pf.alignment = WD_ALIGN_PARAGRAPH.LEFT

        for j, line in enumerate(page_lines):
            # 防止个别超长行撑破版面
            line = line[:118]
            run = p.add_run(line)
            set_run_font(run)
            if j < len(page_lines) - 1:
                run.add_break()

        # 末页不加分页符
        if idx < len(pages) - 1:
            p.add_run().add_break(WD_BREAK.PAGE)

    doc.save(out_path)
    return len(pages)


def try_pdf(docx_path, pdf_path):
    """尝试用本机 Word 转 PDF；没有 Word 就跳过。"""
    try:
        import win32com.client as win32
    except ImportError:
        print("\n[PDF] 未安装 pywin32，跳过。可手动用 Word「另存为 PDF」。")
        return False

    try:
        word = win32.Dispatch("Word.Application")
        word.Visible = False
        d = word.Documents.Open(os.path.abspath(docx_path))
        d.SaveAs(os.path.abspath(pdf_path), FileFormat=17)  # 17 = wdFormatPDF
        d.Close(False)
        word.Quit()
        return True
    except Exception as e:
        print("\n[PDF] 转换失败：{}".format(e))
        print("      可用 Word 打开 docx → 另存为 PDF。")
        return False


def main():
    ap = argparse.ArgumentParser(description="软著源程序文档生成器")
    ap.add_argument("--name", default="",
                    help="软件全称（不含版本号），如「收拾我的小房间游戏软件」")
    ap.add_argument("--version", default="V1.0", help="版本号，默认 V1.0")
    ap.add_argument("--out", default=os.path.join(ROOT, "docs"), help="输出目录")
    ap.add_argument("--pdf", action="store_true", help="额外导出 PDF")
    args = ap.parse_args()

    # 名字没给就提醒 —— 这是最容易搞错的地方
    name = args.name.strip()
    if not name:
        print("=" * 62)
        print("⚠️  你没有指定 --name。")
        print()
        print("   软著登记的「软件全称」必须与抖音小游戏名称保持一致，")
        print("   且名称一旦登记就不能改（改了要重走备案）。")
        print()
        print("   正确格式：<游戏名> + 游戏软件")
        print("   例：游戏叫《收拾我的小房间》→ 软著全称填《收拾我的小房间游戏软件》")
        print()
        print("   ⚠️ 不要加「小游戏」「H5」「抖音版」这类后缀。")
        print("=" * 62)
        name = input("\n请输入软件全称（直接回车用占位名）: ").strip()
        if not name:
            name = "房间物品消消乐游戏软件"
            print("→ 使用占位名「{}」，出证前请务必改成正式名称重新生成。".format(name))

    print("\n软件名称：{}".format(name))
    print("版 本 号：{}".format(args.version))

    blocks, total = collect()
    if total == 0:
        print("\n❌ 没有收集到任何代码，检查 js/ 目录。")
        return 1

    code_lines, used = build_lines(blocks)
    pages = (used + LINES_PER_PAGE - 1) // LINES_PER_PAGE

    print("\n最终：{} 行 / {} 页（每页 ≤{} 行）".format(used, pages, LINES_PER_PAGE))
    if pages < 60:
        print("  → 不足 60 页，按官方规定「整本提交」。")

    os.makedirs(args.out, exist_ok=True)
    safe = re.sub(r'[\\/:*?"<>|]', "_", name)
    docx_path = os.path.join(args.out, "软著-源程序-{}.docx".format(safe))

    build_docx(name, args.version, code_lines, docx_path)
    print("\n✅ DOCX 已生成：{}".format(docx_path))

    if args.pdf:
        pdf_path = docx_path[:-5] + ".pdf"
        if try_pdf(docx_path, pdf_path):
            print("✅ PDF 已生成：{}".format(pdf_path))

    print("\n提交前自查：")
    print("  [ ] 页眉每页都有「软件名称 + 版本号 + 页码」")
    print("  [ ] 每页 ≥50 行（本文件实际 {} 行/页）".format(LINES_PER_PAGE))
    print("  [ ] 页数与源码总行数匹配，无空白页")
    print("  [ ] 无无关水印")
    print("  [ ] 打印预览确认没有超出页边距的行")
    return 0


if __name__ == "__main__":
    sys.exit(main())
