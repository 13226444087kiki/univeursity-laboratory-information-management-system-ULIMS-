from datetime import date

from docx import Document
from docx.enum.section import WD_SECTION_START
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


TITLE = "高校实验室信息管理系统项目总结报告"
SUBTITLE = "个人总结报告"
NAME = "曾琳然"
PROJECT_NAME = "高校实验室信息管理系统"
OUTPUT_NAME = f"{PROJECT_NAME}项目总结报告_{NAME}.docx"


def set_run_font(run, *, size=11, bold=False, color="000000", name="Microsoft YaHei"):
    run.font.name = name
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = RGBColor.from_string(color)
    r = run._element
    rPr = r.get_or_add_rPr()
    rFonts = rPr.rFonts
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.append(rFonts)
    rFonts.set(qn("w:ascii"), "Calibri")
    rFonts.set(qn("w:hAnsi"), "Calibri")
    rFonts.set(qn("w:eastAsia"), name)


def set_paragraph_format(paragraph, *, before=0, after=6, line_spacing=1.1, first_line=None):
    fmt = paragraph.paragraph_format
    fmt.space_before = Pt(before)
    fmt.space_after = Pt(after)
    fmt.line_spacing = line_spacing
    if first_line is not None:
        fmt.first_line_indent = Inches(first_line)


def set_cell_margins(cell, top=80, start=120, bottom=80, end=120):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcMar = tcPr.find(qn("w:tcMar"))
    if tcMar is None:
        tcMar = OxmlElement("w:tcMar")
        tcPr.append(tcMar)
    for side, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tcMar.find(qn(f"w:{side}"))
        if node is None:
            node = OxmlElement(f"w:{side}")
            tcMar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def shade_cell(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = tcPr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tcPr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_table_geometry(table, widths, indent=120):
    table.autofit = False
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    tbl = table._tbl
    tblPr = tbl.tblPr

    def ensure(tag):
        node = tblPr.find(qn(tag))
        if node is None:
            node = OxmlElement(tag.split("}")[-1] if "}" in tag else tag)
            tblPr.append(node)
        return node

    tblW = ensure("w:tblW")
    tblW.set(qn("w:w"), "9360")
    tblW.set(qn("w:type"), "dxa")
    tblInd = ensure("w:tblInd")
    tblInd.set(qn("w:w"), str(indent))
    tblInd.set(qn("w:type"), "dxa")
    tblLayout = ensure("w:tblLayout")
    tblLayout.set(qn("w:type"), "fixed")

    tblGrid = tbl.tblGrid
    for child in list(tblGrid):
        tblGrid.remove(child)
    for width in widths:
        gridCol = OxmlElement("w:gridCol")
        gridCol.set(qn("w:w"), str(int(width)))
        tblGrid.append(gridCol)

    for row in table.rows:
        for idx, width in enumerate(widths):
            row.cells[idx].width = Inches(width / 1440)
            set_cell_margins(row.cells[idx])


def set_cell_text(cell, text, *, bold=False, font_size=10.5, align=WD_ALIGN_PARAGRAPH.LEFT):
    cell.text = ""
    paragraph = cell.paragraphs[0]
    paragraph.alignment = align
    set_paragraph_format(paragraph, before=0, after=0, line_spacing=1.05)
    run = paragraph.add_run(text)
    set_run_font(run, size=font_size, bold=bold)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_margins(cell)


def add_heading(doc, text, level=1):
    paragraph = doc.add_paragraph(style=f"Heading {level}")
    paragraph.paragraph_format.keep_with_next = True
    paragraph.paragraph_format.keep_together = True
    if level == 1:
        set_paragraph_format(paragraph, before=16, after=8, line_spacing=1.05)
        size, color = 16, "2E74B5"
    elif level == 2:
        set_paragraph_format(paragraph, before=12, after=6, line_spacing=1.05)
        size, color = 13, "2E74B5"
    else:
        set_paragraph_format(paragraph, before=8, after=4, line_spacing=1.05)
        size, color = 12, "1F4D78"
    run = paragraph.add_run(text)
    set_run_font(run, size=size, bold=True, color=color)
    return paragraph


def add_body(doc, text, *, first_line=0.32, after=6):
    paragraph = doc.add_paragraph()
    set_paragraph_format(paragraph, before=0, after=after, line_spacing=1.1, first_line=first_line)
    run = paragraph.add_run(text)
    set_run_font(run, size=11)
    return paragraph


def add_bullet(doc, text):
    paragraph = doc.add_paragraph(style="List Bullet")
    set_paragraph_format(paragraph, before=0, after=4, line_spacing=1.1)
    run = paragraph.add_run(text)
    set_run_font(run, size=11)
    return paragraph


def add_number(doc, text):
    paragraph = doc.add_paragraph(style="List Number")
    set_paragraph_format(paragraph, before=0, after=4, line_spacing=1.1)
    run = paragraph.add_run(text)
    set_run_font(run, size=11)
    return paragraph


def add_label_detail_table(doc, rows, widths, header_fill="F2F4F7", font_size=10.5):
    table = doc.add_table(rows=len(rows), cols=2)
    table.style = "Table Grid"
    set_table_geometry(table, widths, indent=120)
    for r_idx, (key, value) in enumerate(rows):
        set_cell_text(table.cell(r_idx, 0), key, bold=True, font_size=font_size)
        set_cell_text(table.cell(r_idx, 1), value, font_size=font_size)
    return table


def add_contribution_table(doc, rows):
    widths = [1800, 3900, 3660]
    table = doc.add_table(rows=1, cols=3)
    table.style = "Table Grid"
    set_table_geometry(table, widths, indent=120)
    headers = ["模块/阶段", "我的主要工作", "形成的成果"]
    for idx, header in enumerate(headers):
        set_cell_text(table.rows[0].cells[idx], header, bold=True, font_size=10, align=WD_ALIGN_PARAGRAPH.CENTER)
        shade_cell(table.rows[0].cells[idx], "F2F4F7")
    for row in rows:
        cells = table.add_row().cells
        for idx, value in enumerate(row):
            align = WD_ALIGN_PARAGRAPH.CENTER if idx == 0 else WD_ALIGN_PARAGRAPH.LEFT
            set_cell_text(cells[idx], value, font_size=9.8, align=align)
    return table


def build_document():
    doc = Document()
    section = doc.sections[0]
    section.page_width = Inches(8.5)
    section.page_height = Inches(11)
    section.top_margin = Inches(1)
    section.bottom_margin = Inches(1)
    section.left_margin = Inches(1)
    section.right_margin = Inches(1)
    section.header_distance = Inches(0.492)
    section.footer_distance = Inches(0.492)

    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)
    normal._element.rPr.rFonts.set(qn("w:ascii"), "Calibri")
    normal._element.rPr.rFonts.set(qn("w:hAnsi"), "Calibri")
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")

    for style_name, size, color in (
        ("Heading 1", 16, "2E74B5"),
        ("Heading 2", 13, "2E74B5"),
        ("Heading 3", 12, "1F4D78"),
    ):
        style = doc.styles[style_name]
        style.font.name = "Calibri"
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = RGBColor.from_string(color)
        style._element.rPr.rFonts.set(qn("w:ascii"), "Calibri")
        style._element.rPr.rFonts.set(qn("w:hAnsi"), "Calibri")
        style._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_paragraph_format(title, before=2, after=2, line_spacing=1.0)
    run = title.add_run(TITLE)
    set_run_font(run, size=20, bold=True, color="000000")

    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_paragraph_format(subtitle, before=0, after=10, line_spacing=1.0)
    run = subtitle.add_run(SUBTITLE)
    set_run_font(run, size=12, color="666666")

    meta_rows = [
        ("姓名", NAME),
        ("项目名称", PROJECT_NAME),
        ("开发周期", "16周（3月20日 - 6月中旬）"),
        ("个人角色", "设备资产管理模块负责人"),
        ("文档日期", date(2026, 6, 29).isoformat()),
    ]
    add_label_detail_table(doc, meta_rows, [1800, 7560], header_fill="F2F4F7", font_size=10.5)

    intro = (
        "本报告结合我在高校实验室信息管理系统中的参与过程，从项目背景、个人职责、开发收获、"
        "现存不足与后续优化方向等方面，对个人阶段性工作进行总结。"
    )
    add_body(doc, intro, first_line=0.3, after=8)

    add_heading(doc, "一、项目背景与个人定位", 1)
    add_body(
        doc,
        "高校实验室信息管理系统面向课程排课、场地预约、设备耗材借还、教学记录和消息通知等真实业务场景，"
        "目标是把原本分散在线下表格、纸质单据和人工沟通中的流程统一到一个可追踪、可统计、可审批的数字化平台中。",
        first_line=0.3,
        after=6,
    )
    add_body(
        doc,
        "在项目推进过程中，我主要承担设备资产管理模块的需求整理、页面联调、业务状态梳理与测试验证工作，"
        "重点围绕设备档案、借用续借、归还、维修和报废五类核心流程展开实现与优化。",
        first_line=0.3,
        after=6,
    )

    add_heading(doc, "二、我的主要工作", 1)
    add_contribution_table(
        doc,
        [
            (
                "需求分析",
                "梳理设备管理中的常见问题，明确设备档案、借用审批、归还登记、维修记录和报废流程的字段与状态变化。",
                "形成设备资产管理模块的功能清单和业务流转说明。",
            ),
            (
                "页面与交互",
                "配合前端页面完成设备列表、表单弹窗、状态筛选、详情查看与操作按钮布局，确保关键字段一目了然。",
                "提升模块可用性，减少操作人员在设备信息维护中的误操作。",
            ),
            (
                "业务联调",
                "与后端接口对接设备新增、编辑、借用、归还、维修和报废接口，处理状态回写、表单校验和异常提示。",
                "保证设备生命周期状态与数据库记录保持一致。",
            ),
            (
                "测试与修正",
                "对借用重复提交、设备维修期间不可借出、归还后状态恢复等场景进行逐项测试并修复。",
                "增强模块稳定性，降低冲突数据和状态错乱的风险。",
            ),
        ],
    )

    add_heading(doc, "三、开发过程中的重点收获", 1)
    add_bullet(doc, "我更系统地理解了实验室设备从入库到借用、维修、报废的完整生命周期，能够站在业务流程角度去设计数据状态。")
    add_bullet(doc, "在前后端协同开发中，我对接口参数、状态枚举、表单校验和异常提示的联动关系有了更清晰的认识。")
    add_bullet(doc, "通过与队友对齐统一的字段命名、页面风格和操作反馈，我进一步体会到团队项目中“标准一致”比“单点完成”更重要。")
    add_bullet(doc, "这次项目也让我意识到，真正可用的管理系统不只是“功能能跑”，还要考虑管理员实际操作时的效率、容错和可追溯性。")

    add_heading(doc, "四、项目中的问题与改进", 1)
    add_number(doc, "状态流转复杂：设备借用、维修、归还、报废之间存在状态约束，开发时需要反复核对状态切换条件，避免出现不可逆或冲突状态。")
    add_number(doc, "信息展示易拥挤：设备编号、名称、规格、存放位置、状态、责任人等字段较多，前端展示需要在完整性和可读性之间做平衡。")
    add_number(doc, "审批体验仍可加强：当前主要依赖站内流程，后续可以加入更直观的提醒方式和批量处理能力，提高管理员效率。")
    add_number(doc, "统计维度还不够丰富：后续可以围绕借用频次、维修频率、闲置率等指标补充图表分析，让设备管理更具决策参考价值。")

    add_heading(doc, "五、个人总结", 1)
    add_body(
        doc,
        "通过参与本项目，我不仅掌握了设备资产管理模块的实现方法，也更深入理解了一个高校实验室信息管理系统"
        "如何从真实业务出发进行拆分、设计和落地。项目开发过程让我在需求理解、接口联调、页面表达、测试排查和团队协作"
        "等方面都得到了明显提升。",
        first_line=0.3,
        after=6,
    )
    add_body(
        doc,
        "总体来看，这次课程项目让我认识到，软件开发的价值不只在于完成代码，更在于把复杂业务梳理清楚、把流程做顺、"
        "把数据管住。今后如果继续迭代该系统，我希望在智能提醒、数据可视化和更精细的权限控制等方面继续完善，"
        "让系统更贴近高校实验室的实际使用需求。",
        first_line=0.3,
        after=0,
    )

    return doc


def main():
    doc = build_document()
    doc.save(OUTPUT_NAME)


if __name__ == "__main__":
    main()
