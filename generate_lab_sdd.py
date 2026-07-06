from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION_START
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


DOC_TITLE = "高校实验室信息管理系统"
DOC_SUBTITLE = "系统设计说明书（SDD）"


def set_run_font(run, font_name="Microsoft YaHei", size=None, bold=None, italic=None, color=None):
    run.font.name = font_name
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    rfonts.set(qn("w:ascii"), font_name)
    rfonts.set(qn("w:hAnsi"), font_name)
    rfonts.set(qn("w:eastAsia"), font_name)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.font.bold = bold
    if italic is not None:
        run.font.italic = italic
    if color is not None:
        run.font.color.rgb = RGBColor.from_string(color.replace("#", ""))


def set_paragraph_format(paragraph, before=0, after=0, line_spacing=1.15, alignment=None, space_before=None, space_after=None):
    fmt = paragraph.paragraph_format
    fmt.space_before = Pt(space_before if space_before is not None else before)
    fmt.space_after = Pt(space_after if space_after is not None else after)
    fmt.line_spacing = line_spacing
    if alignment is not None:
        paragraph.alignment = alignment


def set_cell_margins(cell, top=80, start=120, bottom=80, end=120):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = tc_pr.find(qn("w:tcMar"))
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for side, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{side}"))
        if node is None:
            node = OxmlElement(f"w:{side}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def shade_cell(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_text(cell, text, *, bold=False, font_size=10.5, align=WD_ALIGN_PARAGRAPH.LEFT, color=None):
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = align
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.05
    run = p.add_run(text)
    set_run_font(run, size=font_size, bold=bold, color=color)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_margins(cell)


def set_table_geometry(table, widths, indent=120):
    table.autofit = False
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    table.allow_autofit = False
    tbl = table._tbl
    tblPr = tbl.tblPr

    def ensure_child(tag):
        node = tblPr.find(qn(tag))
        if node is None:
            node = OxmlElement(tag.split("}")[-1] if "}" in tag else tag)
            tblPr.append(node)
        return node

    tblW = tblPr.find(qn("w:tblW"))
    if tblW is None:
        tblW = OxmlElement("w:tblW")
        tblPr.append(tblW)
    tblW.set(qn("w:w"), "9360")
    tblW.set(qn("w:type"), "dxa")

    tblInd = tblPr.find(qn("w:tblInd"))
    if tblInd is None:
        tblInd = OxmlElement("w:tblInd")
        tblPr.append(tblInd)
    tblInd.set(qn("w:w"), str(indent))
    tblInd.set(qn("w:type"), "dxa")

    tblLayout = tblPr.find(qn("w:tblLayout"))
    if tblLayout is None:
        tblLayout = OxmlElement("w:tblLayout")
        tblPr.append(tblLayout)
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


def add_heading(doc, text, level=1):
    p = doc.add_paragraph(style=f"Heading {level}")
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.space_before = Pt(18 if level == 1 else 12 if level == 2 else 10)
    p.paragraph_format.space_after = Pt(8 if level == 1 else 6 if level == 2 else 4)
    run = p.add_run(text)
    size = {1: 16, 2: 13, 3: 12}.get(level, 11)
    color = {1: "2E74B5", 2: "2E74B5", 3: "1F4D78"}.get(level, "000000")
    set_run_font(run, size=size, bold=True, color=color)
    return p


def add_body(doc, text, *, align=WD_ALIGN_PARAGRAPH.LEFT, before=0, after=6, line_spacing=1.15, bold=False):
    p = doc.add_paragraph()
    p.alignment = align
    set_paragraph_format(p, before=before, after=after, line_spacing=line_spacing)
    run = p.add_run(text)
    set_run_font(run, size=11, bold=bold)
    return p


def add_bullet(doc, text, level=0):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    if level:
        p.paragraph_format.left_indent = Inches(0.25 * level)
    run = p.add_run(text)
    set_run_font(run, size=11)
    return p


def add_number(doc, text, level=0):
    p = doc.add_paragraph(style="List Number")
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    if level:
        p.paragraph_format.left_indent = Inches(0.25 * level)
    run = p.add_run(text)
    set_run_font(run, size=11)
    return p


def add_info_table(doc, rows, widths):
    table = doc.add_table(rows=len(rows), cols=2)
    set_table_geometry(table, widths)
    table.style = "Table Grid"
    for r_idx, (key, value) in enumerate(rows):
        set_cell_text(table.cell(r_idx, 0), key, bold=True, font_size=10.5, align=WD_ALIGN_PARAGRAPH.LEFT)
        set_cell_text(table.cell(r_idx, 1), value, font_size=10.5, align=WD_ALIGN_PARAGRAPH.LEFT)
    return table


def add_grid_table(doc, headers, rows, widths, header_fill="F2F4F7", font_size=10):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    set_table_geometry(table, widths)
    hdr = table.rows[0].cells
    for i, title in enumerate(headers):
        set_cell_text(hdr[i], title, bold=True, font_size=font_size, align=WD_ALIGN_PARAGRAPH.CENTER)
        shade_cell(hdr[i], header_fill)
    for row in rows:
        cells = table.add_row().cells
        for i, value in enumerate(row):
            align = WD_ALIGN_PARAGRAPH.CENTER if i == 0 or i == 1 else WD_ALIGN_PARAGRAPH.LEFT
            set_cell_text(cells[i], value, font_size=font_size, align=align)
    return table


def add_note(doc, text):
    table = doc.add_table(rows=1, cols=1)
    table.style = "Table Grid"
    set_table_geometry(table, [9360])
    cell = table.cell(0, 0)
    set_cell_text(cell, text, font_size=10.5, align=WD_ALIGN_PARAGRAPH.LEFT)
    shade_cell(cell, "F7F8FA")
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

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Microsoft YaHei"
    normal.font.size = Pt(11)
    normal._element.rPr.rFonts.set(qn("w:ascii"), "Microsoft YaHei")
    normal._element.rPr.rFonts.set(qn("w:hAnsi"), "Microsoft YaHei")
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.15

    for style_name, size, color in (("Heading 1", 16, "2E74B5"), ("Heading 2", 13, "2E74B5"), ("Heading 3", 12, "1F4D78")):
        style = styles[style_name]
        style.font.name = "Microsoft YaHei"
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = RGBColor.from_string(color)
        style._element.rPr.rFonts.set(qn("w:ascii"), "Microsoft YaHei")
        style._element.rPr.rFonts.set(qn("w:hAnsi"), "Microsoft YaHei")
        style._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_before = Pt(140)
    title.paragraph_format.space_after = Pt(6)
    r = title.add_run(DOC_TITLE)
    set_run_font(r, size=24, bold=True, color="000000")

    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.paragraph_format.space_before = Pt(0)
    subtitle.paragraph_format.space_after = Pt(18)
    r = subtitle.add_run(DOC_SUBTITLE)
    set_run_font(r, size=16, bold=False, color="000000")

    intro = doc.add_paragraph()
    intro.alignment = WD_ALIGN_PARAGRAPH.CENTER
    intro.paragraph_format.space_after = Pt(10)
    r = intro.add_run("面向 Vue3 前端、Egg.js 后端与微信小程序的实验室综合管理平台")
    set_run_font(r, size=11, color="666666")

    info_rows = [
        ("项目名称", "高校实验室信息管理系统"),
        ("文档版本", "v1.0"),
        ("编写人", "Codex"),
        ("编写日期", date.today().strftime("%Y-%m-%d")),
    ]
    info_table = add_info_table(doc, info_rows, [1800, 7560])
    info_table.alignment = WD_TABLE_ALIGNMENT.CENTER

    note = doc.add_paragraph()
    note.alignment = WD_ALIGN_PARAGRAPH.CENTER
    note.paragraph_format.space_before = Pt(12)
    note.paragraph_format.space_after = Pt(0)
    run = note.add_run("本文档依据项目源码、接口定义、数据库脚本及小程序页面结构整理。")
    set_run_font(run, size=10.5, color="666666")

    doc.add_page_break()

    add_heading(doc, "1 引言", 1)
    add_heading(doc, "1.1 编写目的", 2)
    add_body(
        doc,
        "本文档用于描述高校实验室信息管理系统的总体架构、功能模块、关键业务流程、数据库设计、接口规范、权限与安全方案，以及部署运行方式。文档面向后续开发、测试、验收和维护人员，为系统实现提供统一的设计依据。",
    )
    add_heading(doc, "1.2 项目背景", 2)
    add_body(
        doc,
        "本项目面向高校实验教学与实验室资产管理场景，覆盖教学信息维护、实验室预约、设备借还、耗材领用、课程签到、教学质量记录和统计分析等业务。系统采用 Web 管理端与微信小程序协同的方式，满足管理员、教师、学生和实验技术人员在不同终端上的使用需求。",
    )
    add_heading(doc, "1.3 设计依据", 2)
    for item in [
        "项目 README、后端接口文档与数据库脚本。",
        "前端 Vue3 页面路由、微信小程序页面结构与服务调用逻辑。",
        "后端路由、鉴权中间件、权限中间件及日志服务实现。",
        "项目中已有的初始化数据、配置项与定时任务脚本。",
    ]:
        add_bullet(doc, item)

    add_heading(doc, "2 系统总体设计", 1)
    add_heading(doc, "2.1 系统定位与用户角色", 2)
    add_body(
        doc,
        "系统定位为高校实验室综合业务平台，既支持校内管理人员在 Web 端完成系统配置和教学管理，也支持教师、学生通过微信小程序完成预约、签到、借用和申领等移动端业务。",
    )
    role_rows = [
        ("系统管理员", "负责用户、角色、菜单、权限、配置和日志等基础管理，并处理全局审批和系统维护。"),
        ("教务/实验室管理员", "负责课程、学期、排课、预约、场馆、实验项目、设备与耗材的业务维护。"),
        ("教师", "负责课程排课申请、实验任务维护、预约提交、签到签退、教学质量与报告提交。"),
        ("学生", "负责实验室预约、课程签到、设备借用、耗材申请、实验报告与个人信息维护。"),
        ("实验技术人员", "负责实验资源支持、设备维护、耗材入库出库、实验室现场管理。"),
    ]
    add_grid_table(doc, ["角色", "主要职责"], role_rows, [1800, 7560 - 1800], font_size=10)

    add_heading(doc, "2.2 总体架构", 2)
    add_body(
        doc,
        "系统采用典型的前后端分离 B/S 架构。管理端基于 Vue 3 + Element Plus 构建，移动端基于微信小程序实现；后端以 Egg.js 提供 RESTful API；数据层采用 MySQL 作为主存储，并提供 SQLite 初始化脚本以便本地调试和演示。",
    )
    arch_rows = [
        ("表现层", "Vue3 管理后台、微信小程序、浏览器与小程序开发工具。"),
        ("接口层", "RESTful API，统一使用 /api/v1 前缀，并以 JSON 进行请求与响应。"),
        ("业务层", "鉴权、权限控制、日志记录、排课预约、设备耗材、统计与导出。"),
        ("数据层", "用户、教学、场馆、预约、设备、耗材、通知等业务表，以及系统配置表。"),
    ]
    add_grid_table(doc, ["层级", "职责说明"], arch_rows, [1800, 7560 - 1800], font_size=10)
    add_note(
        doc,
        "系统鉴权采用 JWT；权限控制以角色-菜单-权限为主线，管理员可获得全量配置权限，普通用户则依据角色和授权接口进行访问控制。",
    )

    add_heading(doc, "2.3 技术栈", 2)
    tech_rows = [
        ("前端 Web", "Vue 3、TypeScript、Element Plus、Vue Router、Pinia、Axios、Vite"),
        ("移动端", "微信小程序原生开发，页面按教师、学生与管理员角色分区"),
        ("后端", "Egg.js、TypeScript、JWT、bcryptjs、定时任务与中间件"),
        ("数据库", "MySQL 5.7+；项目同时提供 SQLite 初始化与示例数据脚本"),
        ("辅助能力", "文件上传、表单导出、Word 文档生成、日志记录与审批通知"),
    ]
    add_grid_table(doc, ["技术层", "主要技术"], tech_rows, [1800, 7560 - 1800], font_size=10)

    add_heading(doc, "2.4 功能模块划分", 2)
    module_rows = [
        ("系统管理", "用户、角色、菜单、权限、机构、部门、系统配置、操作日志"),
        ("教学信息管理", "课程、学期、校历、专业、班级、教学任务、节次配置"),
        ("场馆信息管理", "校区、楼宇、房间、楼层平面图"),
        ("实验业务管理", "实验教学任务、实验项目库、实验项目开出、教学质量、实训计划"),
        ("排课与预约管理", "排课、预约、签到签退、使用登记、冲突检测、统计分析"),
        ("设备管理", "设备档案、借用、续借、归还、维修、报废"),
        ("耗材管理", "耗材档案、入库、出库、库存预警、统计与审批"),
        ("通知与消息", "审批通知、逾期提醒、校验提醒、消息中心"),
        ("移动端业务", "预约、签到、设备/耗材申请、课程、个人中心与管理员工作台"),
    ]
    add_grid_table(doc, ["模块", "主要功能"], module_rows, [2100, 7560 - 2100], font_size=10)

    add_heading(doc, "3 关键业务流程设计", 1)
    add_heading(doc, "3.1 登录与权限认证流程", 2)
    for step in [
        "用户在 Web 端或小程序输入账号和密码，前端先做必填校验。",
        "后端校验用户名状态后，使用 bcrypt 对密码进行比对，校验通过后签发 JWT Token。",
        "前端保存 Token，并在后续请求头中统一携带 Authorization: Bearer <token>。",
        "后端中间件先完成身份认证，再依据角色和权限表判断当前接口是否允许访问。",
        "管理员账号在权限判断中拥有全量访问能力，普通用户按授权菜单和 API 权限执行操作。",
    ]:
        add_number(doc, step)

    add_heading(doc, "3.2 实验室预约与审批流程", 2)
    for step in [
        "教师或学生在小程序或管理端选择场地、日期、时段和用途，提交预约申请。",
        "后端写入预约表，同时生成预约编号和待审批状态，并同步写入通知消息。",
        "管理员在审批中心查看待审记录，结合场地冲突、黑名单和时间占用情况进行处理。",
        "审批通过后，系统将预约记录转入可签到状态，并关联后续签到、签退和使用登记。",
        "若审批拒绝或用户主动取消，系统回收对应时段，并将状态回写为拒绝或取消。",
    ]:
        add_number(doc, step)

    add_heading(doc, "3.3 设备借用、归还与续借流程", 2)
    for step in [
        "用户在设备页面查看设备状态，提交借用申请并填写用途、归还日期等信息。",
        "审批通过后生成借用单，设备状态转为借出或待领取。",
        "用户领取设备后，系统记录领取人、领取时间与实际借用状态。",
        "归还时系统回写归还信息，并在需要时恢复设备可借状态。",
        "如借用期需要延长，用户可提交续借申请，审批通过后更新归还日期并同步通知。",
    ]:
        add_number(doc, step)

    add_heading(doc, "3.4 耗材入库、出库与预警流程", 2)
    for step in [
        "管理员维护耗材基础信息、分类、供应商、库存上限与预警阈值。",
        "入库单提交后进入审批流程，审批通过后增加库存并记录库存变更流水。",
        "出库申请支持单项或批量方式，审批通过后扣减可用库存。",
        "系统根据最小库存、锁定库存和可用库存自动生成预警记录和站内通知。",
        "库存盘点后，系统按实盘结果修正账面库存并保留差异记录。",
    ]:
        add_number(doc, step)

    add_heading(doc, "3.5 课程签到、签退与报告流程", 2)
    for step in [
        "教师创建课程档案或排课申请，管理端完成课程与实验室的关联。",
        "课程执行当天，学生或教师在小程序中扫描签到码或进入课程详情页完成签到。",
        "课程结束后执行签退，系统统计签到、签退与异常情况。",
        "教师或学生可提交课程报告、教学记录或实验质量分析材料，供后续统计和审核使用。",
    ]:
        add_number(doc, step)

    add_heading(doc, "4 数据库设计", 1)
    add_heading(doc, "4.1 设计原则", 2)
    for item in [
        "围绕业务对象进行分表设计，减少单表冗余，便于权限控制和扩展。",
        "核心列表查询配合索引，针对学期、状态、审批状态、房间、申请人等高频过滤条件建立索引。",
        "系统同时保留 MySQL 初始化脚本与 SQLite 兼容脚本，方便开发、调试与演示环境切换。",
        "通过主表、关联表和日志表的组合，确保业务数据可追溯、可统计、可审计。",
    ]:
        add_bullet(doc, item)

    add_heading(doc, "4.2 核心数据表", 2)
    db_rows = [
        ("系统基础表", "sys_user, sys_role, sys_permission, sys_menu, sys_organization, sys_department, sys_config, sys_operation_log"),
        ("教学基础表", "edu_course, edu_semester, edu_calendar, edu_major, edu_class, edu_teaching_task, edu_time_slot"),
        ("场馆基础表", "ven_campus, ven_building, ven_room, ven_floor_plan"),
        ("实验业务表", "lab_scheduling, lab_reservation, lab_teaching_request, lab_usage_registration, lab_collision_log, lab_notification"),
        ("设备资产表", "equ_equipment, equ_equipment_attachment, equ_borrow_record, equ_renew_request, equ_repair_record, equ_operation_log"),
        ("耗材库存表", "consumable_category, consumable_supplier, consumable, stock_in, stock_out, stock_log, consumable_warning"),
    ]
    add_grid_table(doc, ["类别", "代表性数据表"], db_rows, [1800, 7560 - 1800], font_size=10)

    add_heading(doc, "4.3 关键关系说明", 2)
    relation_rows = [
        ("用户 - 角色", "sys_user_role 关联用户和角色，实现一人多角色或一角多人。"),
        ("角色 - 菜单/权限", "sys_role_menu 与 sys_role_permission 绑定菜单与接口访问范围。"),
        ("课程 - 教学任务 - 排课", "课程和教学任务构成教学主线，排课结果沉淀到实验室调度表。"),
        ("预约 - 签到 - 使用登记", "预约审批后形成签到条件，最终在使用登记表中沉淀执行结果。"),
        ("设备 - 借用/维修/报废", "设备主表配合借还、续借、维修、报废记录，形成资产全生命周期。"),
        ("耗材 - 入库/出库/预警", "耗材表与库存流水、预警表联动，支持库存变化和异常监控。"),
    ]
    add_grid_table(doc, ["关系", "说明"], relation_rows, [1800, 7560 - 1800], font_size=10)

    add_heading(doc, "4.4 典型表结构说明", 2)
    add_body(doc, "以下列出若干核心表的关键字段，用于说明系统的物理数据设计。")
    tables = [
        ("sys_user", "id, username, password, real_name, phone, email, avatar, status, last_login_time, last_login_ip"),
        ("edu_course", "id, course_code, course_name, course_category, credit, theory_hours, experiment_hours, status"),
        ("ven_room", "id, room_number, name, building_id, floor, type, seats, area, equipment, status"),
        ("lab_reservation", "id, reservation_code, semester_id, building_id, room_id, use_date, week_no, time_slot, applicant_id, approval_status"),
        ("equ_borrow_record", "id, borrow_code, equipment_id, applicant_id, borrow_date, expect_return_date, status, approval_user_id"),
        ("consumable", "id, consumable_no, consumable_name, category_id, specification, unit, stock, min_stock, max_stock, supplier_id"),
    ]
    add_grid_table(doc, ["表名", "关键字段"], tables, [2200, 7560 - 2200], font_size=9.5)

    add_heading(doc, "5 接口设计", 1)
    add_heading(doc, "5.1 接口规范", 2)
    api_rules = [
        "基础路径统一为 /api/v1。",
        "除登录接口外，请求头必须携带 Authorization: Bearer <JWT Token>。",
        "所有接口返回统一 JSON 结构：code、message、data。",
        "常见错误码包括 400 参数错误、401 未授权、403 无权限、404 资源不存在和 500 服务器错误。",
    ]
    for item in api_rules:
        add_bullet(doc, item)

    add_heading(doc, "5.2 核心接口清单", 2)
    api_rows = [
        ("认证", "POST /api/v1/auth/login", "用户登录，返回 JWT 与基础用户信息"),
        ("认证", "GET /api/v1/auth/info", "获取当前登录用户信息、角色、权限与菜单"),
        ("认证", "PUT /api/v1/auth/password", "修改当前用户密码"),
        ("系统", "GET/POST/PUT/DELETE /api/v1/users", "用户管理"),
        ("系统", "GET/POST/PUT/DELETE /api/v1/roles", "角色管理"),
        ("系统", "GET/POST/PUT/DELETE /api/v1/menus", "菜单管理与导出"),
        ("系统", "GET/POST/PUT/DELETE /api/v1/permissions", "接口权限管理"),
        ("教学", "GET/POST/PUT/DELETE /api/v1/courses", "课程管理"),
        ("教学", "GET/POST/PUT/DELETE /api/v1/semesters", "学期管理"),
        ("教学", "GET/POST/PUT/DELETE /api/v1/calendars", "校历管理"),
        ("教学", "GET/POST/PUT/DELETE /api/v1/time-slots", "节次管理"),
        ("场馆", "GET/POST/PUT/DELETE /api/v1/campuses", "校区管理"),
        ("场馆", "GET/POST/PUT/DELETE /api/v1/buildings", "楼宇管理"),
        ("场馆", "GET/POST/PUT/DELETE /api/v1/rooms", "房间管理"),
        ("业务", "GET/POST/PUT/DELETE /api/v1/experiment-tasks", "实验教学任务"),
        ("业务", "GET/POST/PUT/DELETE /api/v1/experiment-projects", "实验项目库"),
        ("业务", "GET/POST/PUT/DELETE /api/v1/experiment-offers", "实验项目开出"),
        ("业务", "GET/POST/PUT/DELETE /api/v1/experiment-quality", "实验课程教学质量"),
        ("业务", "GET/POST/PUT/DELETE /api/v1/training-plans", "实训教学计划"),
        ("调度", "GET/POST/PUT /api/v1/reservation", "预约与审批"),
        ("调度", "GET/POST/PUT /api/v1/teaching-request", "排课申请与审批"),
        ("调度", "GET/POST/PUT /api/v1/usage-registration", "使用登记"),
        ("消息", "GET/PUT /api/v1/notification", "消息列表、已读与未读统计"),
    ]
    add_grid_table(doc, ["子系统", "接口", "用途"], api_rows, [1300, 3900, 4160], font_size=9.2)

    add_heading(doc, "5.3 典型返回结构", 2)
    add_body(
        doc,
        "系统接口采用统一响应约定，成功时返回 code=200；失败时通过 message 给出具体原因。前端与小程序只需围绕统一返回结构做状态处理和错误提示即可。",
    )
    sample = doc.add_paragraph()
    sample.paragraph_format.left_indent = Inches(0.2)
    sample.paragraph_format.space_after = Pt(6)
    sample_run = sample.add_run(
        '{\n  "code": 200,\n  "message": "成功",\n  "data": { "token": "...", "userInfo": { ... } }\n}'
    )
    set_run_font(sample_run, font_name="Consolas", size=9.5)

    add_heading(doc, "6 安全与权限设计", 1)
    security_rows = [
        ("身份认证", "使用 JWT 作为无状态令牌，登录成功后由前端统一携带。"),
        ("密码保护", "后端使用 bcryptjs 对密码进行哈希存储，不保存明文密码。"),
        ("权限控制", "通过角色、菜单和 API 权限三层控制实现 RBAC。"),
        ("接口防护", "认证中间件和权限中间件拦截未登录或无权访问请求。"),
        ("审计追踪", "登录、退出、修改密码、资源审批等关键行为写入操作日志。"),
        ("跨域配置", "后端允许前端与小程序开发环境访问，便于联调。"),
        ("输入校验", "控制层对关键字段进行必填、格式和状态校验，减少脏数据写入。"),
    ]
    add_grid_table(doc, ["安全点", "设计说明"], security_rows, [1600, 7760], font_size=10)
    add_bullet(doc, "管理员账号拥有全局管理能力，普通用户则仅能访问其授权范围内的页面与接口。")
    add_bullet(doc, "系统配置表可用于扩展登录重试、消息提醒、耗材预警等可配置项，便于后期运维。")

    add_heading(doc, "7 非功能设计", 1)
    nf_rows = [
        ("性能", "列表类接口以分页、过滤和索引查询为主；数据表围绕高频条件建立索引，减少全表扫描。"),
        ("可维护性", "后端按 controller / service / middleware / extend / schedule 分层组织，职责清晰。"),
        ("可扩展性", "功能模块通过 RESTful 资源式接口持续扩展，前端路由与小程序页面也采用模块化组织。"),
        ("可靠性", "关键业务写入日志并保留审批、变更、通知记录，便于追踪问题和回溯历史。"),
        ("可移植性", "提供 MySQL 初始化脚本和 SQLite 兼容脚本，降低环境切换成本。"),
    ]
    add_grid_table(doc, ["维度", "设计说明"], nf_rows, [1200, 8160], font_size=10)
    add_body(
        doc,
        "项目中还包含定时清理日志脚本和数据导出能力，能够支持后续在教学环境、测试环境和生产环境之间的平滑迁移。",
    )

    add_heading(doc, "8 部署与运行设计", 1)
    add_heading(doc, "8.1 运行环境", 2)
    env_rows = [
        ("Node.js", ">= 18.0.0"),
        ("数据库", "MySQL 5.7+"),
        ("前端开发环境", "Vite 构建，浏览器或 Web 服务器部署"),
        ("移动端开发", "微信开发者工具"),
        ("后端端口", "7001"),
        ("数据库连接", "localhost:3306 / lab_management"),
    ]
    add_grid_table(doc, ["环境", "要求"], env_rows, [1800, 7560 - 1800], font_size=10)

    add_heading(doc, "8.2 部署步骤", 2)
    for step in [
        "导入数据库初始化脚本，创建基础业务表、示例配置和初始账号。",
        "修改后端数据库连接参数，确认 JWT 密钥、跨域策略和端口配置。",
        "启动后端服务，检查认证接口、用户信息接口和基础资源接口是否可用。",
        "执行前端构建并部署静态资源，确保管理端路由和接口代理正常。",
        "在微信开发者工具中导入小程序目录，配置接口地址后进行联调与预览。",
        "正式发布前，使用测试账号验证登录、审批、预约、借还、入库和出库流程。",
    ]:
        add_number(doc, step)

    add_heading(doc, "8.3 测试账号与说明", 2)
    add_note(doc, "开发与演示环境可使用默认管理员账号进行联调：用户名 admin，密码 123456。正式环境应在首次部署后立即修改默认密码。")

    add_heading(doc, "9 附录", 1)
    add_heading(doc, "9.1 数据字典", 2)
    dict_rows = [
        ("状态值", "1 表示启用或正常，0 表示禁用或停用。"),
        ("审批状态", "pending、approved、rejected、cancelled 等，具体状态在各业务表中保持一致。"),
        ("用户角色", "admin、teacher、student、technician 等。"),
        ("课程类别", "必修、选修、公选等。"),
        ("实验类型", "基础、综合、设计等。"),
    ]
    add_grid_table(doc, ["名称", "说明"], dict_rows, [1600, 7760], font_size=10)

    add_heading(doc, "9.2 版本历史", 2)
    ver_rows = [
        ("v1.0", "2026-06-26", "根据当前项目源码整理完成系统设计说明书初稿"),
    ]
    add_grid_table(doc, ["版本", "日期", "说明"], ver_rows, [1200, 1600, 6560], font_size=9.8)

    return doc


def main():
    output = Path.cwd() / "高校实验室信息管理系统_系统设计说明书.docx"
    doc = build_document()
    doc.save(output)
    print(output)


if __name__ == "__main__":
    main()
