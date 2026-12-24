# -*- coding: utf-8 -*-
"""
生成《房间物品碰碰碰游戏软件》软件说明书（软著申请材料）
用法：
    python tools/build-manual.py
输出：
    docs/房间物品碰碰碰游戏软件-软件说明书.docx

注意：中文引号一律使用「」，避免与 Python 字符串定界符冲突。
"""
import io
import json
import os

from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOT_DIR = os.path.join(ROOT, "preview", "manual")
SCENE_DIR = os.path.join(ROOT, "preview", "scenes")
OUT_DIR = os.path.join(ROOT, "docs")

# 软件名称：必须与软著登记名称、抖音小游戏名称保持一致。
# 优先级：--name 参数 > 环境变量 GAME_NAME > 默认占位名。
# 改名后重新生成：python tools/build-manual.py --name "收拾我的小房间"
GAME_NAME = os.environ.get("GAME_NAME", "房间物品碰碰碰游戏软件")
OUT = os.path.join(OUT_DIR, GAME_NAME + "-软件说明书.docx")

CN_FONT = "宋体"
CN_HEI = "黑体"
EN_FONT = "Times New Roman"

INK = RGBColor(0x33, 0x33, 0x33)
ACCENT = RGBColor(0xD9, 0x5F, 0x24)
GREY = RGBColor(0x77, 0x6A, 0x5C)


# ---------------------------------------------------------------- 基础工具
def set_run_font(run, cn=CN_FONT, en=EN_FONT, size=None, bold=None, color=None):
    run.font.name = en
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    rfonts.set(qn("w:ascii"), en)
    rfonts.set(qn("w:hAnsi"), en)
    rfonts.set(qn("w:eastAsia"), cn)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color


def add_page_number_footer(section, text):
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(text + "    第 ")
    set_run_font(r, size=9, color=GREY)
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    run_el = OxmlElement("w:r")
    rpr = OxmlElement("w:rPr")
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), "18")
    rpr.append(sz)
    run_el.append(rpr)
    t = OxmlElement("w:t")
    t.text = "1"
    run_el.append(t)
    fld.append(run_el)
    p._p.append(fld)
    r2 = p.add_run(" 页")
    set_run_font(r2, size=9, color=GREY)


def para(doc, text, size=10.5, bold=False, align=None, space_before=0, space_after=6,
         color=INK, indent_chars=0, line=1.6):
    p = doc.add_paragraph()
    if align is not None:
        p.alignment = align
    pf = p.paragraph_format
    pf.space_before = Pt(space_before)
    pf.space_after = Pt(space_after)
    pf.line_spacing = line
    if indent_chars:
        pf.first_line_indent = Pt(size * indent_chars)
    r = p.add_run(text)
    set_run_font(r, size=size, bold=bold, color=color)
    return p


def heading(doc, text, level=1):
    sizes = {1: 15, 2: 12.5, 3: 11}
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_before = Pt(14 if level == 1 else 10)
    pf.space_after = Pt(7 if level == 1 else 5)
    pf.line_spacing = 1.4
    if level == 1:
        pf.keep_with_next = True
    r = p.add_run(text)
    set_run_font(r, cn=CN_HEI, size=sizes[level], bold=True,
                 color=ACCENT if level == 1 else INK)
    return p


def bullet(doc, text, size=10.5):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(0.75)
    pf.first_line_indent = Cm(-0.4)
    pf.space_before = Pt(0)
    pf.space_after = Pt(3)
    pf.line_spacing = 1.55
    r = p.add_run("· ")
    set_run_font(r, size=size, bold=True, color=ACCENT)
    r2 = p.add_run(text)
    set_run_font(r2, size=size, color=INK)
    return p


def figure(doc, filename, caption, width_cm=6.6):
    path = os.path.join(SHOT_DIR, filename)
    if not os.path.exists(path):
        print("  [警告] 缺少截图: " + filename)
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(2)
    # 图片与图注必须同页：给图片段落设置与下段同页
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.keep_together = True
    p.add_run().add_picture(path, width=Cm(width_cm))

    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.space_before = Pt(0)
    cap.paragraph_format.space_after = Pt(11)
    cap.paragraph_format.keep_together = True
    r = cap.add_run(caption)
    set_run_font(r, size=9, color=GREY)


def _no_borders(tbl):
    """去掉表格所有边框。"""
    tblPr = tbl._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement("w:" + edge)
        el.set(qn("w:val"), "none")
        el.set(qn("w:sz"), "0")
        borders.append(el)
    tblPr.append(borders)


def scene_grid(doc, pairs):
    """两列排布房间场景图，节省页数。"""
    t = doc.add_table(rows=2, cols=2)
    t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    _no_borders(t)
    for i, (fn, cap) in enumerate(pairs):
        path = os.path.join(SCENE_DIR, fn)
        cell = t.cell(0, i)
        cell.text = ""
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        if os.path.exists(path):
            p.add_run().add_picture(path, width=Cm(6.2))
        else:
            print("  [警告] 缺少场景图: " + fn)
        c2 = t.cell(1, i)
        c2.text = ""
        cp = c2.paragraphs[0]
        cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = cp.add_run(cap)
        set_run_font(r, size=9, color=GREY)


def table(doc, headers, rows, widths=None, size=9.5):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    hdr = t.rows[0].cells
    for i, h in enumerate(headers):
        hdr[i].text = ""
        p = hdr[i].paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(h)
        set_run_font(r, cn=CN_HEI, size=size, bold=True)
        shd = OxmlElement("w:shd")
        shd.set(qn("w:val"), "clear")
        shd.set(qn("w:fill"), "FAEDDD")
        hdr[i]._tc.get_or_add_tcPr().append(shd)

    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ""
            p = cells[i].paragraphs[0]
            if i > 0:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run(str(v))
            set_run_font(r, size=size)

    if widths:
        for i, w in enumerate(widths):
            if i >= len(t.columns):
                break
            for row in t.rows:
                row.cells[i].width = Cm(w)
    return t


def spacer(doc, pt=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1
    r = p.add_run("")
    set_run_font(r, size=pt * 0.6)


def load_levels():
    p = os.path.join(SHOT_DIR, "levels.json")
    if not os.path.exists(p):
        return []
    with io.open(p, encoding="utf-8") as f:
        return json.load(f)


# ---------------------------------------------------------------- 正文
def main():
    if not os.path.isdir(OUT_DIR):
        os.makedirs(OUT_DIR)

    doc = Document()

    sec = doc.sections[0]
    sec.page_width = Cm(21.0)
    sec.page_height = Cm(29.7)
    sec.top_margin = Cm(2.2)
    sec.bottom_margin = Cm(2.0)
    sec.left_margin = Cm(2.4)
    sec.right_margin = Cm(2.2)

    style = doc.styles["Normal"]
    style.font.name = EN_FONT
    style.font.size = Pt(10.5)
    style.element.rPr.rFonts.set(qn("w:eastAsia"), CN_FONT)

    add_page_number_footer(sec, GAME_NAME + " 软件说明书")

    # ========================= 封面 =========================
    spacer(doc, 40)
    para(doc, GAME_NAME, size=26, bold=True,
         align=WD_ALIGN_PARAGRAPH.CENTER, space_after=6, color=ACCENT)
    para(doc, "软 件 说 明 书", size=17, bold=True,
         align=WD_ALIGN_PARAGRAPH.CENTER, space_after=30, color=INK)

    table(
        doc,
        ["项目", "内容"],
        [
            ["软件名称", GAME_NAME],
            ["软件版本", "V1.0"],
            ["软件分类", "游戏软件 / 休闲益智类"],
            ["开发语言", "JavaScript（HTML5）"],
            ["运行环境", "支持 HTML5 的现代浏览器"],
            ["文档类型", "软件说明书（用户手册 / 操作说明）"],
            ["编写日期", "2026 年 11 月"],
        ],
        widths=[4.2, 9.0],
        size=10,
    )

    spacer(doc, 30)
    para(doc, "本说明书用于说明「" + GAME_NAME + "」V1.0 的安装、启动、功能与操作方法，"
              "作为计算机软件著作权登记的申请材料之一。",
         size=10, align=WD_ALIGN_PARAGRAPH.CENTER, color=GREY)

    doc.add_page_break()

    # ========================= 目录 =========================
    heading(doc, "目　录", 1)
    toc = [
        ("一、软件概述", "（一）软件简介　（二）主要特点　（三）适用范围"),
        ("二、运行环境", "（一）硬件环境　（二）软件环境　（三）支持设备"),
        ("三、安装与启动", "（一）获取文件　（二）启动方式　（三）首次运行"),
        ("四、界面与导航", "（一）首页　（二）关卡地图　（三）游戏界面"),
        ("五、核心玩法", "（一）基本规则　（二）操作方式　（三）消除机制　（四）胜负判定"),
        ("六、卡槽系统", "（一）卡槽构成　（二）广告扩容　（三）告急提示"),
        ("七、道具系统", "（一）道具种类　（二）使用规则　（三）补充方式"),
        ("八、关卡与难度", "（一）关卡结构　（二）难度曲线　（三）必解保障"),
        ("九、3D 房间展示", "（一）功能说明　（二）房间构成　（三）拼图解锁　（四）旋转操作　（五）房间主题"),
        ("十、结算与存档", "（一）胜利结算　（二）失败结算　（三）进度存档"),
        ("十一、设置与合规", "（一）设置项　（二）AI 素材标识　（三）用户协议"),
        ("十二、玩法策略指引", "（一）优先消两件　（二）控制节奏　（三）先表层后深层　"
                                "（四）道具时机　（五）扩容取舍"),
        ("十三、技术与实现说明", "（一）总体架构　（二）数据结构　（三）渲染策略　"
                                    "（四）3D 实现　（五）音效合成　（六）难度标定　（七）兼容降级"),
        ("十四、常见问题", "（一）运行问题　（二）玩法问题　（三）数据问题"),
        ("附录一", "30 关参数详表"),
        ("附录二", "房间场景插画"),
        ("附录三", "功能一览表"),
    ]
    for name, sub in toc:
        p = doc.add_paragraph()
        pf = p.paragraph_format
        pf.space_before = Pt(2)
        pf.space_after = Pt(6)
        pf.line_spacing = 1.35
        r = p.add_run(name)
        set_run_font(r, cn=CN_HEI, size=11.5, bold=True)
        r2 = p.add_run("　　" + sub)
        set_run_font(r2, size=9, color=GREY)

    doc.add_page_break()

    # ========================= 一、软件概述 =========================
    heading(doc, "一、软件概述", 1)

    heading(doc, "（一）软件简介", 2)
    para(doc,
         "《" + GAME_NAME + "》是一款以「整理房间」为题材的单机休闲益智游戏。"
         "玩家面对一个堆满物品的房间，需要逐件取出物品放入底部的暂存卡槽，"
         "当卡槽中出现三个相同的物品时自动消除。把所有物品清理完毕即通过本关。",
         indent_chars=2)
    para(doc,
         "游戏采用「三层堆叠」的棋盘结构：物品并非平铺，而是分层叠放，"
         "上层的物品会遮挡下层，玩家只能点击当前未被遮挡的物品。"
         "这一机制让游戏在简单的三消规则之上，增加了空间规划与先后顺序的策略性。",
         indent_chars=2)
    para(doc,
         "游戏共 30 个关卡，分布在 10 个不同主题的房间中，每 3 关构成一个房间。"
         "每通过一关，房间里就会点亮一件家具；三关全部通过，"
         "玩家可获得该房间的 3D 立体展示，并可手动旋转查看。",
         indent_chars=2)

    figure(doc, "01-home.png", "图 1-1　游戏首页")

    heading(doc, "（二）主要特点", 2)
    bullet(doc, "堆叠式三消：物品分层叠放，上层遮挡下层，点击顺序影响成败。")
    bullet(doc, "必有解设计：每一局的棋盘均由反向生成算法构造，保证 100% 可通关。")
    bullet(doc, "精确难度曲线：全部 30 个关卡的通过率经模拟玩家反复标定，误差小于 2%。")
    bullet(doc, "9 格卡槽：默认开放 7 格，另 2 格可通过观看激励广告逐格解锁。")
    bullet(doc, "房间场景：10 个房间各有独立的场景插画，视觉风格统一而各具辨识度。")
    bullet(doc, "3D 房间拼图：每关解锁一件家具，三关集齐后以 3D 立体形式呈现。")
    bullet(doc, "零依赖运行：纯前端实现，无需安装、无需联网、无需注册账号。")

    heading(doc, "（三）适用范围", 2)
    para(doc,
         "本软件适用于各类希望利用碎片时间进行轻度休闲的用户，"
         "以及喜爱益智解谜、收纳整理题材的玩家。游戏不含内购，不含社交功能，"
         "未成年人可在监护人指导下使用。",
         indent_chars=2)

    doc.add_page_break()

    # ========================= 二、运行环境 =========================
    heading(doc, "二、运行环境", 1)

    heading(doc, "（一）硬件环境", 2)
    table(
        doc,
        ["项目", "最低配置", "推荐配置"],
        [
            ["处理器", "双核 1.5 GHz", "四核 2.0 GHz 及以上"],
            ["内存", "2 GB", "4 GB 及以上"],
            ["存储空间", "20 MB 可用空间", "50 MB 及以上"],
            ["显示分辨率", "720 × 1280", "1080 × 1920 及以上"],
            ["输入设备", "触摸屏或鼠标", "触摸屏"],
        ],
        widths=[3.4, 5.0, 5.2],
    )

    heading(doc, "（二）软件环境", 2)
    table(
        doc,
        ["项目", "要求"],
        [
            ["操作系统", "Windows / macOS / Android / iOS 均可"],
            ["运行载体", "支持 HTML5 的现代浏览器"],
            ["浏览器版本", "Chrome 90+、Edge 90+、Safari 14+、Firefox 90+"],
            ["网络要求", "游戏本体无需联网（观看广告时除外）"],
            ["本地存储", "需启用 localStorage（用于保存游戏进度）"],
            ["脚本要求", "需启用 JavaScript"],
        ],
        widths=[3.4, 10.0],
    )

    heading(doc, "（三）支持设备", 2)
    para(doc,
         "本软件针对竖屏手机进行操作优化，界面按 9:16 比例设计，"
         "在平板与桌面浏览器上会以居中手机画幅的形式呈现，操作方式一致。",
         indent_chars=2)
    para(doc,
         "建议在屏幕宽度不小于 360 像素的设备上运行，以获得完整的视觉体验。"
         "在小屏幕设备上，界面会自动压缩道具按钮高度、隐藏次要信息行，"
         "保证棋盘区域始终有足够的操作空间。",
         indent_chars=2)

    doc.add_page_break()

    # ========================= 三、安装与启动 =========================
    heading(doc, "三、安装与启动", 1)

    heading(doc, "（一）获取文件", 2)
    para(doc, "本软件为纯前端应用，无需编译安装。程序文件结构如下：", indent_chars=2)
    table(
        doc,
        ["文件 / 目录", "说明"],
        [
            ["index.html", "程序入口页面"],
            ["css/style.css", "主界面样式表"],
            ["css/room3d.css", "3D 房间与合规页样式表"],
            ["js/engine.js", "核心引擎（棋盘生成、可解性、模拟器）"],
            ["js/levels.js", "关卡与难度参数"],
            ["js/levels.data.js", "难度标定数据"],
            ["js/scenery.js", "房间场景插画"],
            ["js/room3d.js", "3D 房间展示"],
            ["js/sound.js", "音效合成"],
            ["js/store.js", "本地存档"],
            ["js/app.js", "交互与界面逻辑"],
        ],
        widths=[4.6, 9.0],
    )

    heading(doc, "（二）启动方式", 2)
    para(doc, "方式一：直接打开", size=10.5, bold=True, space_before=6, space_after=3)
    para(doc,
         "双击 index.html 文件，使用默认浏览器打开即可开始游戏。",
         indent_chars=2)

    para(doc, "方式二：本地服务器（推荐）", size=10.5, bold=True, space_before=8, space_after=3)
    para(doc,
         "部分浏览器对本地文件的 localStorage 有安全限制，可能导致进度无法保存。"
         "此时可使用随附的静态服务器：",
         indent_chars=2)
    para(doc, "　　node tools/serve.js", size=10, color=ACCENT, space_after=3)
    para(doc,
         "启动后在浏览器访问 http://localhost:8000 即可。"
         "同一局域网内的手机可通过终端显示的局域网地址访问。",
         indent_chars=2)

    heading(doc, "（三）首次运行", 2)
    para(doc,
         "首次进入游戏会显示首页，点击「怎么玩」可查看玩法说明，"
         "点击「开始收拾」进入关卡地图。游戏进度自动保存在本机，"
         "再次打开时自动恢复。",
         indent_chars=2)

    figure(doc, "02-tutorial.png", "图 3-1　玩法说明弹窗")

    doc.add_page_break()

    # ========================= 四、界面与导航 =========================
    heading(doc, "四、界面与导航", 1)
    para(doc,
         "游戏由三个主要界面构成：首页、关卡地图、游戏界面。"
         "通过按钮在各界面之间切换，左上角返回按钮可随时退回上一级。",
         indent_chars=2)

    heading(doc, "（一）首页", 2)
    para(doc,
         "首页展示游戏名称、核心玩法插画与主操作入口。包含以下元素：",
         indent_chars=2)
    bullet(doc, "标题与副标题：显示游戏名称与一句话说明。")
    bullet(doc, "玩法图块：五枚代表性物品图标，旋转浮动。")
    bullet(doc, "「开始收拾」按钮：进入关卡地图；若已有进度，文字变为「继续第 N 关」。")
    bullet(doc, "「怎么玩」按钮：弹出玩法说明。")
    bullet(doc, "右下角齿轮：打开设置面板。")
    bullet(doc, "底部进度摘要：显示已收拾房间数、星星总数与金币数。")

    heading(doc, "（二）关卡地图", 2)
    para(doc,
         "关卡地图按房间分组展示 30 个关卡，每 3 关归入一个房间。",
         indent_chars=2)
    bullet(doc, "房间分组头：显示房间图标、名称与关卡区间。")
    bullet(doc, "房间入口条：横跨整行，显示该房间的 3 段进度条，右侧提示「查看 3D」或「预览」。")
    bullet(doc, "关卡卡片：显示关卡序号、物品件数、星级评分与难度标签。")
    bullet(doc, "锁定状态：尚未解锁的关卡显示为灰色并带锁图标。")
    bullet(doc, "顶部金币：显示当前金币数量。")

    figure(doc, "12-map-progress.png", "图 4-1　关卡地图（含房间入口）")

    heading(doc, "（三）游戏界面", 2)
    para(doc, "游戏界面自上而下分为五个区域：", indent_chars=2)
    table(
        doc,
        ["区域", "内容说明"],
        [
            ["顶部栏", "返回按钮、关卡序号、房间名称、重玩按钮"],
            ["状态栏", "剩余物品数、卡槽已放数量、居中大号倒计时与「＋」加时按钮；右侧显示连消提示"],
            ["棋盘区", "堆叠的物品，可点击的亮色显示，被遮挡的灰暗显示；同一设备上 30 关卡片尺寸一致"],
            ["卡槽区", "9 个暂存格按 5 列 2 行排列，含 2 个广告解锁位；上方显示已放数量与卡槽告急提示"],
            ["道具区", "撤销、移出、洗牌、提示四个道具按钮"],
        ],
        widths=[3.0, 10.6],
    )

    figure(doc, "04-game-level1.png", "图 4-2　游戏界面（第 1 关）")

    doc.add_page_break()

    # ========================= 五、核心玩法 =========================
    heading(doc, "五、核心玩法", 1)

    heading(doc, "（一）基本规则", 2)
    para(doc, "游戏的核心循环为：点击物品 → 进入卡槽 → 凑齐三个 → 自动消除。", indent_chars=2)
    table(
        doc,
        ["规则项", "说明"],
        [
            ["棋盘结构", "物品分层堆叠，上层遮挡下层"],
            ["可点判定", "只有完全未被遮挡的物品可以点击"],
            ["入槽规则", "点击后物品飞入卡槽，同种图案自动相邻排列"],
            ["消除条件", "卡槽内同一图案累计达到 3 个，立即消除"],
            ["通关条件", "棋盘与卡槽全部清空"],
            ["失败条件", "卡槽已满且无法继续消除，或倒计时归零"],
        ],
        widths=[3.2, 10.4],
    )

    heading(doc, "（二）操作方式", 2)
    para(doc, "游戏为全触屏 / 鼠标单击操作，无需拖动与多点触控：", indent_chars=2)
    bullet(doc, "点击物品：将其放入卡槽，同时播放飞入动画与音效。")
    bullet(doc, "点击道具：立即生效或弹出确认面板。")
    bullet(doc, "点击卡槽广告位：弹出广告确认面板。")
    bullet(doc, "拖拽 3D 房间：在房间展示面板中按住并左右拖动可旋转查看。")

    heading(doc, "（三）消除机制", 2)
    para(doc,
         "当卡槽中出现同一图案的第 3 个物品时，系统立即将这三个物品移除，"
         "并播放消除动画、粒子特效与音效。连续多轮消除会累计连消次数，"
         "连消次数会在界面右上角以「连消 ×N」的形式提示，并影响最终星级评定。",
         indent_chars=2)
    para(doc,
         "消除时，卡槽中同种图案始终相邻排列：新物品入槽前会先查找同类物品的位置，"
         "插入到其右侧，从而保证同类物品视觉上聚集，方便玩家判断进度。",
         indent_chars=2)

    heading(doc, "（四）胜负判定", 2)
    para(doc, "系统在每次消除结算后立即检查以下两种状态：", indent_chars=2)
    bullet(doc, "通关：棋盘无剩余物品，且卡槽为空。")
    bullet(doc, "失败：卡槽占用数达到当前容量上限，且无法凑成三连。")
    para(doc,
         "为防止误判，系统在进行判定前会等待消除动画完成，"
         "确保所有可消除的组合都已处理完毕。",
         indent_chars=2)
    para(doc,
         "限时规则：第 1、2 关限时 60 秒，第 3 关起 120 秒，倒计时以大字显示在界面顶部正中。"
         "时间耗尽时弹出「时间到」面板，可看一次激励广告加 30 秒，"
         "或花 100 金币加 10 秒继续本局；打开加时面板或观看广告期间倒计时会自动暂停。",
         indent_chars=2)

    figure(doc, "05-game-playing.png", "图 5-1　游戏进行中")

    doc.add_page_break()

    # ========================= 六、卡槽系统 =========================
    heading(doc, "六、卡槽系统", 1)

    heading(doc, "（一）卡槽构成", 2)
    para(doc,
         "卡槽位于界面底部，共 9 格，按 5 列 2 行排布（每格约 59 像素见方）。其中前 7 格默认开放，"
         "第 8、9 格为广告解锁位。卡槽容量即为当前可用的格子数量，"
         "也是失败判定的依据。",
         indent_chars=2)
    table(
        doc,
        ["状态", "可用格数", "第 8 格", "第 9 格"],
        [
            ["初始状态", "7 格", "可解锁（显示「看广告」）", "锁定（显示锁图标）"],
            ["观看 1 次广告后", "8 格", "已开放", "可解锁"],
            ["观看 2 次广告后", "9 格", "已开放", "已开放"],
        ],
        widths=[3.8, 2.8, 4.6, 3.4],
    )
    para(doc,
         "两个广告位必须按顺序解锁：第 9 格在第 8 格解锁之前不可点击。"
         "扩容仅在当前这一局内有效，重新开局后恢复为 7 格。",
         indent_chars=2)

    figure(doc, "07-slot-ad-offer.png", "图 6-1　卡槽扩容确认面板")

    heading(doc, "（二）广告扩容", 2)
    para(doc, "点击卡槽中带「看广告」字样的格子，系统弹出确认面板：", indent_chars=2)
    bullet(doc, "面板说明「看一段短广告，本局卡槽会多出一格」。")
    bullet(doc, "点击「看广告解锁卡槽」进入广告播放，倒计时结束后卡槽立即扩容。")
    bullet(doc, "点击「先不用」可取消，不消耗任何资源。")
    bullet(doc, "广告为主动选择，不存在强制观看或自动播放。")

    figure(doc, "09-ad-playing.png", "图 6-2　激励广告播放中")

    heading(doc, "（三）告急提示", 2)
    para(doc,
         "为保证玩家能清晰判断风险，系统在卡槽接近上限时给出两级提示：",
         indent_chars=2)
    bullet(doc, "剩 2 格：卡槽上方显示橙色「只剩 2 格」。")
    bullet(doc, "剩 1 格：显示红色「只剩 1 格！」并闪烁。")
    bullet(doc, "已满：显示「卡槽已满」并立即进入失败结算。")

    figure(doc, "06-slot-warning.png", "图 6-3　卡槽告急提示")

    doc.add_page_break()

    # ========================= 七、道具系统 =========================
    heading(doc, "七、道具系统", 1)

    heading(doc, "（一）道具种类", 2)
    para(doc, "游戏提供四种道具，每种在每局开始时各有 1 次使用机会：", indent_chars=2)
    table(
        doc,
        ["道具", "功能说明"],
        [
            ["撤销", "回退上一步操作，恢复到点击之前的状态"],
            ["移出", "将卡槽中最后 3 个物品放回棋盘"],
            ["洗牌", "重新分配棋盘上剩余物品的图案位置"],
            ["提示", "高亮显示当前最值得点击的物品"],
        ],
        widths=[2.6, 11.0],
    )

    heading(doc, "（二）使用规则", 2)
    bullet(doc, "道具按钮右上角显示剩余次数，为 0 时按钮变为半透明。")
    bullet(doc, "点击后立即生效，无需二次确认。")
    bullet(doc, "撤销可回退普通点击、移出、洗牌等操作，但不可回退广告行为。")
    bullet(doc, "洗牌采用重新构造图案的方式，保证洗牌后棋盘仍然有解。")

    heading(doc, "（三）补充方式", 2)
    para(doc,
         "当道具次数用尽时，点击该道具会弹出补充面板。"
         "观看一次激励广告可获得该道具 1 次使用机会。"
         "补充面板明确标注「看广告 +1 次」，并提供「算了」按钮供玩家放弃。",
         indent_chars=2)

    figure(doc, "08-prop-ad.png", "图 7-1　道具补充面板")

    doc.add_page_break()

    # ========================= 八、关卡与难度 =========================
    heading(doc, "八、关卡与难度", 1)

    heading(doc, "（一）关卡结构", 2)
    para(doc,
         "游戏共 30 关，分为 10 个房间，每个房间 3 关。"
         "关卡按序号依次解锁，通过当前关卡后自动解锁下一关。"
         "每个关卡包含以下可调参数：",
         indent_chars=2)
    table(
        doc,
        ["参数", "取值范围", "对难度的影响"],
        [
            ["物品总件数", "21 ~ 180 件", "件数越多，局面越长，容错越低"],
            ["图案种类", "3 ~ 9 种", "种类越多，凑齐三连越困难"],
            ["占用格数", "18 ~ 30 格（网格上限 5×6）", "格数越多，视野越分散"],
            ["平均堆叠层数", "1.3 ~ 6.0 层", "层数越深，遮挡越严重"],
        ],
        widths=[3.2, 4.0, 6.4],
    )

    heading(doc, "（二）难度曲线", 2)
    para(doc,
         "游戏的难度并非凭感觉设定，而是通过模拟玩家反复测量后标定。"
         "设计目标通过率如下表所示：",
         indent_chars=2)
    table(
        doc,
        ["关卡", "目标通过率", "难度定位"],
        [
            ["第 1 关", "90%", "入门，绝大多数新玩家能过"],
            ["第 2 关", "30%", "明显变难"],
            ["第 3 关", "20%", "超级难"],
            ["第 4 关", "10%", "从这关起每关 −1%"],
            ["第 5 ~ 12 关", "9% → 2%", "逐关递减"],
            ["第 13 ~ 30 关", "1%", "封底，全游戏最高难度"],
        ],
        widths=[3.4, 4.2, 6.0],
    )
    para(doc,
         "经蒙特卡洛模拟实测，30 个关卡的实测通过率与目标值的平均偏差为 0.17 个百分点，"
         "最大偏差 1.66 个百分点（第 1 关，仍在 ±1.8 个百分点的容差内）。"
         "1% 目标组（第 13~30 关共用同一难度参数）合并 36018 局统计，标准误约 0.06 个百分点。",
         indent_chars=2)

    heading(doc, "（三）必解保障", 2)
    para(doc,
         "为避免出现「系统黑我」的挫败感，游戏采用反向生成算法构造棋盘：",
         indent_chars=2)
    bullet(doc, "先将棋盘完全填满，再反复挑选三个当前可点击的位置。")
    bullet(doc, "赋予这三个位置相同图案，并将它们从棋盘移除。")
    bullet(doc, "重复此过程直至棋盘清空。")
    para(doc,
         "由于每次移除的三个物品在当时都是可点击的，"
         "这一移除顺序本身即构成一条合法通关路径，"
         "因此每一局棋盘都保证 100% 有解。",
         indent_chars=2)
    para(doc,
         "这一性质同时被用于两处：其一是生成阶段的自检，"
         "其二是洗牌道具的实现——洗牌并非随机交换图案，"
         "而是在「当前仍存活」的牌这个子图上重新执行一次反向生成，"
         "因此洗牌之后棋盘依然保证可解。",
         indent_chars=2)

    doc.add_page_break()

    # ========================= 九、3D 房间展示 =========================
    heading(doc, "九、3D 房间展示", 1)

    heading(doc, "（一）功能说明", 2)
    para(doc,
         "每 3 个关卡对应一个房间。当玩家通过该房间的关卡时，"
         "房间中的家具会逐件点亮，形成拼图式的收集进度。"
         "三关全部通关后，房间以完整的三维立体形式呈现，"
         "玩家可按住画面左右拖动，从不同角度观察整个房间。",
         indent_chars=2)
    para(doc, "3D 房间展示入口有两个：", indent_chars=2)
    bullet(doc, "结算面板：每次通关后，结算页显示房间拼图进度，并提供查看按钮。")
    bullet(doc, "关卡地图：每个房间分组下方有一条房间入口，可随时点击查看。")
    para(doc,
         "房间的呈现方式是「精装修的立体房间」而非平面插画："
         "地面、后墙、两侧墙面按透视关系组成一个三维空间，"
         "床、衣柜、书桌、冰箱等家具按真实位置摆放在空间内，"
         "并带有落地投影与体积感。",
         indent_chars=2)

    heading(doc, "（二）房间构成", 2)
    para(doc,
         "每个房间由三类元素组成，按下表分层摆放：",
         indent_chars=2)
    table(
        doc,
        ["层次", "内容", "摆放方式"],
        [
            ["墙饰", "窗户、挂画、挂钟、层架", "贴在后墙上，不参与拼图"],
            ["家具", "床、柜、桌、椅、家电等 3 件", "落在地面上，按前后深度排序绘制"],
            ["软装", "地毯、盆栽等", "铺在地面或角落，不参与拼图"],
        ],
        widths=[2.2, 6.6, 5.0],
    )

    heading(doc, "（三）拼图解锁", 2)
    para(doc,
         "房间中的三件核心家具按关卡顺序依次解锁，"
         "未解锁的家具以灰化状态呈现，形成「待补齐」的拼图感：",
         indent_chars=2)
    table(
        doc,
        ["进度", "房间状态", "入口显示", "家具表现"],
        [
            ["0 / 3", "未开始", "预览", "三件家具均为灰色半透明"],
            ["1 / 3", "进行中", "预览", "第 1 件点亮，其余灰色"],
            ["2 / 3", "进行中", "预览", "前 2 件点亮，第 3 件灰色"],
            ["3 / 3", "已完成", "查看 3D", "三件家具全部点亮"],
        ],
        widths=[2.4, 3.0, 3.0, 7.2],
    )
    para(doc,
         "新点亮的家具会播放弹出动画与音效，"
         "未解锁的家具进行灰度处理、降低不透明度并轻微缩小，"
         "与已点亮的家具形成明确的视觉区分。",
         indent_chars=2)

    figure(doc, "20-room-bedroom.png", "图 9-1　3D 房间展示（卧室，三关全部完成）")

    heading(doc, "（四）旋转操作", 2)
    para(doc,
         "在 3D 房间展示面板中，玩家可按住画面并左右拖动，"
         "房间会随之水平旋转，旋转范围为水平方向负 62 度至正 62 度。",
         indent_chars=2)
    para(doc,
         "旋转采用实时重算投影的方式实现：每一次角度变化都会重新计算"
         "房间八个角点与所有家具在屏幕上的位置，因此无论旋转到哪个角度，"
         "墙面、地面、家具之间的前后遮挡关系始终是正确的，"
         "不会出现家具穿透墙面或地面被压扁的情况。",
         indent_chars=2)
    para(doc,
         "松开手指后保持当前角度，方便玩家从不同视角观察房间细节。"
         "旋转为纯视角操作，不会改变任何游戏数据。",
         indent_chars=2)

    figure(doc, "15-room3d-rotated.png", "图 9-2　旋转后的 3D 房间")

    figure(doc, "14-room3d-partial.png", "图 9-3　未解锁房间入口（地图上的房间进度）", width_cm=6.4)

    heading(doc, "（五）十个房间的主题", 2)
    para(doc,
         "每个房间包含三件与该场景主题相符的核心家具，"
         "并配有独立的配色与墙面地面材质。下表列出全部房间的配置：",
         indent_chars=2)
    table(
        doc,
        ["房间", "关卡", "第 1 件家具", "第 2 件家具", "第 3 件家具", "主色调"],
        [
            ["卧室", "1–3", "柔软大床", "双门衣柜", "落地暖灯", "淡紫"],
            ["厨房", "4–6", "整排灶台", "双门冰箱", "圆餐桌", "暖橙"],
            ["浴室", "7–9", "泡泡浴缸", "洗手台", "淋浴花洒", "湖蓝"],
            ["书房", "10–12", "满墙书架", "实木书桌", "阅读椅", "米黄"],
            ["客厅", "13–15", "宽大沙发", "电视柜", "圆茶几", "杏色"],
            ["阳台", "16–18", "三层花架", "藤编吊椅", "小圆桌", "薄荷绿"],
            ["玄关", "19–21", "换鞋柜", "衣帽架", "全身镜", "浅棕"],
            ["儿童房", "22–24", "儿童小床", "玩具架", "小绿植", "樱花粉"],
            ["洗衣房", "25–27", "滚筒洗衣机", "洗涤剂架", "晾衣架", "灰蓝"],
            ["阁楼", "28–30", "旧木箱", "落地老钟", "木梯", "沙色"],
        ],
        widths=[2.2, 2.0, 3.0, 3.0, 2.4, 1.8],
        size=9,
    )

    doc.add_page_break()

    # ========================= 十、结算与存档 =========================
    heading(doc, "十、结算与存档", 1)

    heading(doc, "（一）胜利结算", 2)
    para(doc, "通关后弹出结算面板，包含以下信息：", indent_chars=2)
    bullet(doc, "星级评定：根据剩余卡槽、通关用时与最高连消综合计算，1 至 3 星。")
    bullet(doc, "用时统计：本关耗时（秒）。")
    bullet(doc, "最高连消：本关最大连续消除次数。")
    bullet(doc, "金币奖励：按星级发放，连消达 3 次以上额外奖励。")
    bullet(doc, "房间拼图：显示当前房间的 3 块拼图进度。")
    bullet(doc, "操作按钮：查看房间、下一关、返回地图。")

    figure(doc, "10-win.png", "图 10-1　胜利结算面板")

    heading(doc, "（二）失败结算", 2)
    para(doc,
         "当卡槽已满且无法消除时，弹出失败面板，显示失败原因与剩余物品数量。"
         "面板中的救援选项会根据卡槽状态变化：",
         indent_chars=2)
    table(
        doc,
        ["卡槽状态", "失败面板提供的选项"],
        [
            ["7 格（未扩容）", "再来一次 / 看广告解锁卡槽 / 返回地图"],
            ["8 格（已扩容 1 格）", "再来一次 / 看广告解锁卡槽 / 返回地图"],
            ["9 格（已满配）", "再来一次 / 返回地图"],
        ],
        widths=[3.4, 9.6],
        size=9.5,
    )
    para(doc,
         "「看广告解锁卡槽」可在失败状态下直接扩容一格并继续本局，"
         "相当于一次复活机会。当卡槽已达到 9 格上限时，"
         "不再有可解锁的格子，该按钮会完全隐藏，避免出现无法兑现的广告入口。",
         indent_chars=2)

    figure(doc, "11-lose.png", "图 10-2　失败结算面板（卡槽未满配，含扩容选项）")

    figure(doc, "11b-lose-full.png", "图 10-3　失败结算面板（卡槽已满 9 格，无扩容选项）", width_cm=6.0)

    heading(doc, "（三）进度存档", 2)
    para(doc,
         "游戏的进度数据保存在浏览器本地存储中，存储键名固定，"
         "保存内容包括：已解锁关卡、每关星级、金币数量、音效与震动设置、"
         "以及统计数据（游玩次数、通关次数、失败次数、广告观看次数等）。",
         indent_chars=2)
    para(doc,
         "存档完全保存在用户本机，不会上传至任何服务器。"
         "清除浏览器数据或点击设置中的「清空进度」将导致进度丢失且无法恢复。",
         indent_chars=2)
    para(doc,
         "读取存档时会对数据做合法性校验：关卡序号超出范围、星级不在 1 至 3 之间、"
         "金币为负数等异常值都会被修正为默认值，避免存档损坏导致游戏无法启动。",
         indent_chars=2)

    doc.add_page_break()

    # ========================= 十一、设置与合规 =========================
    heading(doc, "十一、设置与合规", 1)

    heading(doc, "（一）设置项", 2)
    para(doc, "点击首页右下角齿轮进入设置面板，包含以下功能：", indent_chars=2)
    table(
        doc,
        ["设置项", "类型", "说明"],
        [
            ["音效", "开关", "控制点击、消除、通关等全部音效的播放"],
            ["震动反馈", "开关", "控制移动设备上的触感反馈"],
            ["关于本游戏", "入口", "查看版本、游戏信息与 AI 素材标识"],
            ["用户协议", "入口", "查看完整的用户协议条款"],
            ["清空进度", "操作", "清除全部游戏数据，需二次确认"],
        ],
        widths=[3.4, 2.2, 8.0],
    )

    figure(doc, "16-settings.png", "图 11-1　设置面板")

    heading(doc, "（二）AI 素材标识", 2)
    para(doc,
         "依据《互联网信息服务深度合成管理规定》《生成式人工智能服务管理暂行办法》"
         "等相关规定，游戏对 AI 辅助生成的内容作出明确标识：",
         indent_chars=2)
    bullet(doc, "设置面板底部常驻提示：本游戏部分美术素材由 AI 辅助生成，已做人工审核与修改。")
    bullet(doc, "「关于本游戏」页面设置独立的 AI 素材标识区块，说明素材来源与人工审核情况。")
    bullet(doc, "用户协议第 4 条 AI 辅助生成内容说明以完整条款形式载明。")

    figure(doc, "17-about.png", "图 11-2　关于本游戏（含 AI 素材标识）")

    heading(doc, "（三）用户协议", 2)
    para(doc,
         "用户协议共 10 个条款，涵盖协议接受、游戏服务、虚拟物品与广告、"
         "AI 辅助生成内容说明、用户行为规范、知识产权、免责声明、"
         "未成年人保护、协议变更与联系方式。",
         indent_chars=2)
    para(doc,
         "其中第 4 条 AI 辅助生成内容说明细分为 5 款，分别说明素材来源与人工审核、"
         "法规依据与标识方式、不涉及人物深度合成、核心逻辑为人工实现、"
         "以及侵权反馈渠道。",
         indent_chars=2)

    figure(doc, "19-terms-ai.png", "图 11-3　用户协议中的 AI 使用条款")

    doc.add_page_break()

    # ========================= 十二、玩法策略 =========================
    heading(doc, "十二、玩法策略指引", 1)
    para(doc,
         "本章并非强制性规则，而是整理出的一些实用思路，"
         "帮助玩家在卡槽容量有限的前提下提高通关概率。",
         indent_chars=2)

    heading(doc, "（一）优先消已凑两件的图案", 2)
    para(doc,
         "卡槽中某种图案已经存在两件时，第三件就是最高优先级的目标。"
         "此时应优先在棋盘上寻找该图案，因为只要再点一下就能立即腾出两格空间，"
         "而不必继续占用新的格子。",
         indent_chars=2)
    para(doc,
         "反之，在卡槽接近满格时引入一个全新的图案，"
         "等于把三格空间押在了一张还不确定能否凑齐的牌上，风险极高。",
         indent_chars=2)

    heading(doc, "（二）控制新图案的引入节奏", 2)
    para(doc,
         "卡槽的失败判定只看格数是否占满，不看图案种类。"
         "因此真正危险的不是凑不齐三连，而是同时开了太多条线路。",
         indent_chars=2)
    bullet(doc, "卡槽空余 4 格以上时，可以适度引入新图案铺路。")
    bullet(doc, "空余 2 至 3 格时，应只点已存在的图案。")
    bullet(doc, "只剩 1 格时，除能立刻三连的牌之外，不应再点任何牌。")

    heading(doc, "（三）先清表层，再挖深层", 2)
    para(doc,
         "堆叠结构决定了上层不清、下层不可见。"
         "盲目清理某一处会把其它区域的可点牌数量压到很低，"
         "导致后面明明有能用的牌却点不到。",
         indent_chars=2)
    para(doc,
         "较为稳妥的做法是在棋盘上横向铺开，"
         "保持同时可点的牌数量在 6 张以上，选择面才足够宽。",
         indent_chars=2)

    heading(doc, "（四）道具的使用时机", 2)
    table(
        doc,
        ["道具", "推荐时机", "说明"],
        [
            ["撤销", "误点了高风险的牌", "越早用越有价值，卡槽满了已无法挽回"],
            ["移出", "卡槽剩下 1 至 2 格", "一次腾出 3 格，相当于多一次容错"],
            ["洗牌", "图案分布过于集中", "重排后往往能立刻找到可凑三连的组合"],
            ["提示", "局面僵持、看不出下一步", "高亮当前最优解，避免无效思考"],
        ],
        widths=[2.4, 4.4, 6.8],
    )

    heading(doc, "（五）广告扩容的取舍", 2)
    para(doc,
         "卡槽扩容从 7 格增加到 9 格，看似只是多了两格，"
         "但实际容错能力的提升相当明显：可用于周转的安全操作空间从 6 格提升到 8 格，"
         "允许同时开辟的图案线路数量增加约三成。",
         indent_chars=2)
    para(doc,
         "建议在关卡开始前就完成扩容，而不是等到卡槽告急时才补救——"
         "后者往往已经错过了最佳时机。",
         indent_chars=2)

    doc.add_page_break()

    # ========================= 十三、技术与实现 =========================
    heading(doc, "十三、技术与实现说明", 1)
    para(doc,
         "本章简要说明软件的关键实现思路，供技术评审与后续维护参考。",
         indent_chars=2)

    heading(doc, "（一）总体架构", 2)
    para(doc,
         "软件采用纯前端单页应用架构，不依赖任何第三方框架或构建工具，"
         "所有模块以普通脚本形式按顺序加载，通过全局命名空间相互引用。"
         "整体分为四个层次：",
         indent_chars=2)
    table(
        doc,
        ["层次", "模块", "职责"],
        [
            ["数据层", "levels.data.js", "存放标定后的关卡难度参数"],
            ["引擎层", "engine.js / levels.js", "棋盘生成、可解性校验、玩家模拟、难度映射"],
            ["表现层", "scenery.js / room3d.js / sound.js", "房间场景、3D 房间、音效合成"],
            ["交互层", "app.js / store.js", "界面渲染、用户输入、状态管理、本地存档"],
        ],
        widths=[2.2, 5.0, 6.4],
    )

    heading(doc, "（二）棋盘数据结构", 2)
    para(doc,
         "棋盘在内存中以扁平数组加邻接表的形式表示，而不是常见的二维网格。"
         "原因是物品带有抖动偏移，并非严格对齐网格，用坐标判重叠更加准确。",
         indent_chars=2)
    bullet(doc, "每张牌记录：横坐标、纵坐标、层级序号、图案编号、所属格子。")
    bullet(doc, "遮挡关系用两张邻接表表示：covers 记录压住了谁，blockedBy 记录被谁压住。")
    bullet(doc, "两张牌只要横向与纵向距离都小于 1 个格子宽度，即判定为重叠。")
    bullet(doc, "可点判定简化为：blockedBy 列表中不存在仍然存活的牌。")

    heading(doc, "（三）渲染策略", 2)
    para(doc,
         "由于单局牌数最多不到 100 张，界面采用整层重建而非增量更新："
         "每次状态变化后重新构建整个棋盘 DOM，再按层级排定 z-index。"
         "这一做法牺牲了少量性能，但彻底避免了增量更新容易出现的层级错乱问题。",
         indent_chars=2)
    para(doc,
         "为避免重建导致的动画抖动，卡片入场动画使用 CSS animation 并带延迟，"
         "由浏览器合成层独立处理，不阻塞主线程。",
         indent_chars=2)

    heading(doc, "（四）3D 房间的实现", 2)
    para(doc,
         "3D 房间没有引入 WebGL 或第三方 3D 引擎，也没有使用 CSS 3D 平面变换，"
         "而是采用自行实现的透视投影算法：",
         indent_chars=2)
    bullet(doc, "把房间抽象为一个三维长方体，尺寸为 360 × 300 × 250（像素当量）。")
    bullet(doc, "设定虚拟相机：焦距 620、俯角 0.30 弧度、相机高度 26。")
    bullet(doc, "将房间八个角点与每件家具的锚点代入投影公式，算出屏幕坐标。")
    bullet(doc, "用多边形绘制地面、后墙、两侧墙，形成有纵深的空间。")
    bullet(doc, "家具按 z 轴深度排序后依次绘制，保证前后遮挡关系正确。")
    para(doc,
         "投影公式为：先绕垂直轴做 yaw 旋转，再按俯角做俯仰变换，"
         "最后按透视除法换算成屏幕坐标。"
         "旋转交互只需改变 yaw 角度并重新计算一次，"
         "因此任何角度下的几何关系都自然成立。",
         indent_chars=2)
    para(doc,
         "画面最终输出为 SVG。渲染完成后会统计所有图元与家具的包围盒，"
         "用该包围盒作为 viewBox，使房间在任何屏幕上都能完整居中显示，"
         "不会出现内容被裁切的情况。",
         indent_chars=2)
    para(doc,
         "家具本身为内联 SVG 手绘图形，共 34 种，统一使用深色描边、"
         "平涂填色与地面投影。家具配色由房间主色派生出亮部、主色、暗部三级，"
         "保证家具既与房间协调，又明显亮于墙面，形成清晰的前后层次。",
         indent_chars=2)
    para(doc,
         "拖拽交互通过监听指针按下、移动、抬起三个事件实现，"
         "将水平拖动距离按 0.5 的系数映射为旋转角度，"
         "并限制在正负 62 度范围内，防止旋转过度导致视角失效。",
         indent_chars=2)

    heading(doc, "（五）音效合成", 2)
    para(doc,
         "游戏音效不使用任何音频文件，全部由 Web Audio API 实时合成："
         "通过振荡器产生基础波形，配合频率滑动与包络控制，"
         "分别合成了点击、入槽、消除、告急、解锁、通关、失败、金币等音效。",
         indent_chars=2)
    table(
        doc,
        ["音效", "波形", "频率特征"],
        [
            ["点击物品", "三角波", "620 Hz 快速下滑至 380 Hz"],
            ["物品入槽", "正弦波", "340 Hz 下滑至 210 Hz"],
            ["三消", "正弦波加三角波", "基准 680 Hz 上滑，连消时逐级升高"],
            ["卡槽告急", "方波", "300 Hz 双短音"],
            ["卡槽解锁", "正弦波", "四个音阶上行琶音"],
            ["通关", "三角波", "五音阶上行琶音"],
            ["失败", "正弦波", "四音阶下行"],
        ],
        widths=[2.8, 3.8, 7.0],
    )

    heading(doc, "（六）难度标定方法", 2)
    para(doc,
         "难度参数不是人工试出来的，而是通过生成、模拟、统计、反解的闭环标定：",
         indent_chars=2)
    bullet(doc, "为每一关设定一条连续的难度参数 h，范围 0 至 1。")
    bullet(doc, "h 映射到占用格数、图案种类、平均堆叠层数三个维度，再量化为真实棋盘（网格上限 5×6，卡片尺寸各关一致）。")
    bullet(doc, "对每个 h 值生成若干棋盘，用模拟玩家实际对局，统计通过率。")
    bullet(doc, "目标通过率相同的关卡合并成一组统一搜索 h；通过率随 h 单调不增，用二分法逼近目标。")
    bullet(doc, "搜索与上报使用不同随机种子，再用独立的大样本复核，确保结果不是抽样噪声。")
    para(doc,
         "经过上述流程，30 个关卡的实测通过率与目标值的平均偏差为 0.17 个百分点，"
         "最大偏差 1.66 个百分点（第 1 关，容差 ±1.8 个百分点以内）；"
         "1% 目标组 18 关共用同一 h，合并 36018 局统计，标准误约 0.06 个百分点。",
         indent_chars=2)

    heading(doc, "（七）兼容与降级", 2)
    bullet(doc, "若浏览器不支持 Web Audio，音效静默降级，不影响游戏进行。")
    bullet(doc, "若 localStorage 不可用（如隐私模式），游戏仍可正常游玩，仅不保存进度。")
    bullet(doc, "若设备不支持震动 API，触感反馈自动跳过。")
    bullet(doc, "系统检测到用户开启减少动效偏好时，自动关闭大部分动画。")

    # ========================= 十四、常见问题 =========================
    heading(doc, "十四、常见问题", 1)

    heading(doc, "（一）运行问题", 2)
    para(doc, "问：打开后页面空白怎么办？", size=10.5, bold=True, space_before=6, space_after=2)
    para(doc,
         "答：请确认浏览器已启用 JavaScript，且版本符合第二章的软件环境要求。"
         "如使用本地文件方式打开，建议改用随附的静态服务器启动。",
         indent_chars=2)

    para(doc, "问：手机打开时显示不完整？", size=10.5, bold=True, space_before=8, space_after=2)
    para(doc,
         "答：本软件按竖屏设计。若使用横屏，请将设备旋转至竖屏；"
         "若浏览器缩放比例异常，可尝试刷新页面。",
         indent_chars=2)

    para(doc, "问：为什么没有声音？", size=10.5, bold=True, space_before=8, space_after=2)
    para(doc,
         "答：首先确认设置中音效开关已开启。其次，浏览器要求用户与页面产生交互后"
         "才允许播放音频，请在首页点击一次任意按钮后再进入游戏。"
         "若设备处于静音模式，也需先解除静音。",
         indent_chars=2)

    heading(doc, "（二）玩法问题", 2)
    para(doc, "问：为什么有些物品点不动？", size=10.5, bold=True, space_before=8, space_after=2)
    para(doc,
         "答：被上层物品遮挡的物品无法点击，显示为灰暗状态。"
         "需先取走压在上面的物品，下层物品才会亮起变为可点。",
         indent_chars=2)

    para(doc, "问：卡槽满了但还有物品可以凑成三个，为什么判失败？", size=10.5, bold=True, space_before=8, space_after=2)
    para(doc,
         "答：系统在判定前已等待消除动画完成并处理了所有可消除组合。"
         "若仍然判负，说明剩余物品无法在当前步数内凑成三连。",
         indent_chars=2)

    para(doc, "问：看广告扩容后，下一关还是 9 格吗？", size=10.5, bold=True, space_before=8, space_after=2)
    para(doc,
         "答：不是。卡槽扩容仅在当前这一局内有效，重新开局后恢复为默认的 7 格。"
         "这一设定是为了保持关卡的难度设计不被削弱。",
         indent_chars=2)

    para(doc, "问：3D 房间里的家具为什么是灰色的？", size=10.5, bold=True, space_before=8, space_after=2)
    para(doc,
         "答：该房间的关卡尚未全部通过。每通过一关点亮一件家具，"
         "三关全部通关后房间即可完整呈现。",
         indent_chars=2)

    heading(doc, "（三）数据问题", 2)
    para(doc, "问：关闭浏览器后进度会丢失吗？", size=10.5, bold=True, space_before=8, space_after=2)
    para(doc,
         "答：正常情况下不会。进度保存在浏览器本地存储中，重新打开自动恢复。"
         "但若使用了无痕模式、清除了浏览器数据或更换了浏览器，则进度无法保留。",
         indent_chars=2)

    para(doc, "问：如何重新开始游戏？", size=10.5, bold=True, space_before=8, space_after=2)
    para(doc,
         "答：进入设置面板，点击「清空进度」，二次确认后即可重置全部数据。"
         "该操作不可撤销。",
         indent_chars=2)

    para(doc, "问：换手机后进度能同步吗？", size=10.5, bold=True, space_before=8, space_after=2)
    para(doc,
         "答：不能。本软件不含账号系统，数据完全保存在单台设备本地，"
         "不支持跨设备同步。",
         indent_chars=2)

    doc.add_page_break()

    # ========================= 附录一 =========================
    heading(doc, "附录一：30 关参数详表", 1)
    para(doc,
         "下表列出全部 30 个关卡的实际生成参数（取标定后的典型值），"
         "可供校验与调参参考。表中物品件数、图案种类、占用格数、堆叠层数四项"
         "共同决定了该关的难度。",
         indent_chars=2)

    levels = load_levels()
    if levels:
        rows = []
        for r in levels:
            rows.append([
                r["level"], r["room"], r["tiles"], r["types"],
                r["occupied"], r["depth"], str(r["target"]) + "%",
            ])
        table(
            doc,
            ["关卡", "房间", "物品件数", "图案种类", "占用格数", "堆叠层数", "目标通过率"],
            rows,
            widths=[1.7, 2.3, 2.4, 2.2, 2.3, 2.3, 2.7],
            size=8.5,
        )
    else:
        para(doc, "（参数数据文件缺失，请先运行导出脚本。）", color=GREY)

    doc.add_page_break()

    # ========================= 附录二 =========================
    heading(doc, "附录二：十个房间的 3D 效果", 1)
    para(doc,
         "游戏共 10 个房间，每个房间按三维空间呈现，"
         "含地面、墙面、家具与软装，并配有各自的主题配色。"
         "以下为各房间在全部通关后的完整效果。",
         indent_chars=2)

    # 3D 房间渲染图（由 tools/render-rooms3d.js 生成）
    for _fn, _cap in [
        ("3d-bedroom.png", "图 附2-1　卧室"),
        ("3d-kitchen.png", "图 附2-2　厨房"),
        ("3d-bathroom.png", "图 附2-3　浴室"),
        ("3d-study.png", "图 附2-4　书房"),
        ("3d-living.png", "图 附2-5　客厅"),
        ("3d-balcony.png", "图 附2-6　阳台"),
        ("3d-entry.png", "图 附2-7　玄关"),
        ("3d-kids.png", "图 附2-8　儿童房"),
        ("3d-laundry.png", "图 附2-9　洗衣房"),
        ("3d-attic.png", "图 附2-10　阁楼"),
    ]:
        figure(doc, _fn, _cap, width_cm=7.2)

    doc.add_page_break()

    # ========================= 附录三 =========================
    heading(doc, "附录三：功能一览表", 1)
    table(
        doc,
        ["模块", "功能项", "说明"],
        [
            ["首页", "开始游戏", "进入关卡地图，支持断点续玩"],
            ["首页", "玩法说明", "弹窗展示核心规则"],
            ["关卡地图", "关卡选择", "30 关按房间分组展示"],
            ["关卡地图", "房间入口", "查看房间 3D 展示与拼图进度"],
            ["关卡地图", "星级显示", "显示每关获得的星星"],
            ["游戏", "点击取物", "点击未遮挡物品放入卡槽"],
            ["游戏", "三消", "同图案达 3 个自动消除"],
            ["游戏", "进度显示", "实时显示剩余件数与卡槽已放数量"],
            ["游戏", "限时与加时", "第 1、2 关 60 秒，第 3 关起 120 秒；可看广告或花金币加时"],
            ["游戏", "连消提示", "显示当前连消次数"],
            ["卡槽", "9 格容量", "默认 7 格，2 格广告解锁"],
            ["卡槽", "告急提示", "剩余 2 格或 1 格时变色提醒"],
            ["道具", "撤销", "回退上一步"],
            ["道具", "移出", "卡槽最后 3 件放回棋盘"],
            ["道具", "洗牌", "重排棋盘图案，保证仍有解"],
            ["道具", "提示", "高亮推荐点击的物品"],
            ["广告", "卡槽扩容", "卡槽未满配时可看广告扩容 1 格"],
            ["广告", "失败后继续", "卡槽未满配时，失败后可扩容并继续本局"],
            ["3D 房间", "拼图解锁", "每关点亮一件家具"],
            ["3D 房间", "旋转查看", "拖拽旋转，水平正负 62 度"],
            ["结算", "胜利结算", "星级、用时、连消、金币、拼图进度"],
            ["结算", "失败结算", "失败原因、剩余件数、条件性扩容入口"],
            ["存档", "本地保存", "进度、星级、金币、设置"],
            ["设置", "音效开关", "开关全部音效"],
            ["设置", "震动开关", "开关触感反馈"],
            ["设置", "关于本游戏", "版本信息与 AI 素材标识"],
            ["设置", "用户协议", "10 条完整协议条款"],
            ["设置", "清空进度", "重置全部数据"],
        ],
        widths=[2.8, 3.6, 7.2],
        size=9,
    )

    spacer(doc, 14)
    para(doc, "—— 文档结束 ——", size=10, align=WD_ALIGN_PARAGRAPH.CENTER, color=GREY)

    doc.save(OUT)
    print("DOCX ready: " + OUT)


if __name__ == "__main__":
    import argparse

    ap = argparse.ArgumentParser(description="生成软著用的软件说明书")
    ap.add_argument("--name", default="",
                    help="软件名称，须与软著登记名、抖音小游戏名称一致")
    args = ap.parse_args()
    if args.name.strip():
        GAME_NAME = args.name.strip()
        OUT = os.path.join(OUT_DIR, GAME_NAME + "-软件说明书.docx")
    main()
