from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


TITLE = "高校实验室信息管理系统"
SUBTITLE = "软件需求规格说明书（SRS）"


def set_run_font(run, font_name="Microsoft YaHei", size=11, bold=False, color="000000"):
    run.font.name = font_name
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = RGBColor.from_string(color)
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    rfonts.set(qn("w:ascii"), font_name)
    rfonts.set(qn("w:hAnsi"), font_name)
    rfonts.set(qn("w:eastAsia"), font_name)


def set_para(paragraph, before=0, after=6, line_spacing=1.15, alignment=None):
    fmt = paragraph.paragraph_format
    fmt.space_before = Pt(before)
    fmt.space_after = Pt(after)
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


def set_table_geometry(table, widths):
    table.autofit = False
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    tbl = table._tbl
    tbl_pr = tbl.tblPr

    def ensure(tag):
        node = tbl_pr.find(qn(tag))
        if node is None:
            node = OxmlElement(tag.split("}")[-1] if "}" in tag else tag)
            tbl_pr.append(node)
        return node

    tbl_w = ensure("w:tblW")
    tbl_w.set(qn("w:w"), "9360")
    tbl_w.set(qn("w:type"), "dxa")
    tbl_ind = ensure("w:tblInd")
    tbl_ind.set(qn("w:w"), "120")
    tbl_ind.set(qn("w:type"), "dxa")
    tbl_layout = ensure("w:tblLayout")
    tbl_layout.set(qn("w:type"), "fixed")

    tbl_grid = tbl.tblGrid
    for child in list(tbl_grid):
        tbl_grid.remove(child)
    for width in widths:
        col = OxmlElement("w:gridCol")
        col.set(qn("w:w"), str(int(width)))
        tbl_grid.append(col)

    for row in table.rows:
        for idx, width in enumerate(widths):
            row.cells[idx].width = Inches(width / 1440)
            set_cell_margins(row.cells[idx])


def cell_text(cell, text, *, bold=False, size=10.5, align=WD_ALIGN_PARAGRAPH.LEFT):
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = align
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.05
    run = p.add_run(text)
    set_run_font(run, size=size, bold=bold)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_margins(cell)


def add_heading(doc, text, level=1):
    p = doc.add_paragraph()
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.space_before = Pt(18 if level == 1 else 12 if level == 2 else 8)
    p.paragraph_format.space_after = Pt(8 if level == 1 else 6 if level == 2 else 4)
    run = p.add_run(text)
    size = {1: 16, 2: 13, 3: 12}[level]
    color = {1: "2E74B5", 2: "2E74B5", 3: "1F4D78"}[level]
    set_run_font(run, size=size, bold=True, color=color)
    return p


def add_body(doc, text, *, after=6):
    p = doc.add_paragraph()
    set_para(p, after=after)
    run = p.add_run(text)
    set_run_font(run, size=11)
    return p


def add_bullet(doc, text):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    run = p.add_run(text)
    set_run_font(run, size=11)
    return p


def add_number(doc, text):
    p = doc.add_paragraph(style="List Number")
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    run = p.add_run(text)
    set_run_font(run, size=11)
    return p


def add_table(doc, headers, rows, widths, header_fill="F2F4F7", size=10):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    set_table_geometry(table, widths)
    for i, header in enumerate(headers):
        cell_text(table.rows[0].cells[i], header, bold=True, size=size, align=WD_ALIGN_PARAGRAPH.CENTER)
        shade_cell(table.rows[0].cells[i], header_fill)
    for row in rows:
        cells = table.add_row().cells
        for i, value in enumerate(row):
            align = WD_ALIGN_PARAGRAPH.CENTER if i == 0 else WD_ALIGN_PARAGRAPH.LEFT
            cell_text(cells[i], value, size=size, align=align)
    return table


def add_note(doc, text):
    table = doc.add_table(rows=1, cols=1)
    table.style = "Table Grid"
    set_table_geometry(table, [9360])
    cell = table.cell(0, 0)
    cell_text(cell, text, size=10.5)
    shade_cell(cell, "F7F8FA")
    return table


def build_doc():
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
    normal.font.name = "Microsoft YaHei"
    normal.font.size = Pt(11)
    normal._element.rPr.rFonts.set(qn("w:ascii"), "Microsoft YaHei")
    normal._element.rPr.rFonts.set(qn("w:hAnsi"), "Microsoft YaHei")
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_before = Pt(132)
    title.paragraph_format.space_after = Pt(6)
    run = title.add_run(TITLE)
    set_run_font(run, size=24, bold=True)

    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.paragraph_format.space_after = Pt(18)
    run = subtitle.add_run(SUBTITLE)
    set_run_font(run, size=16)

    meta = [
        ("项目名称", TITLE),
        ("文档版本", "v1.0"),
        ("编写人", "Codex"),
        ("编写日期", date.today().strftime("%Y-%m-%d")),
    ]
    add_table(doc, ["项目属性", "内容"], meta, [1800, 7560 - 1800], header_fill="EDEDED", size=10)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(0)
    run = p.add_run("本文档根据项目源码、数据库脚本、前后端页面结构及外部参考资料整理。")
    set_run_font(run, size=10.5, color="666666")

    doc.add_page_break()

    add_heading(doc, "1. 引言", 1)
    add_heading(doc, "1.1 编写目的", 2)
    add_body(doc, "明确高校实验室信息管理系统的需求边界、业务目标和验收依据，为后续系统设计、开发、测试和部署提供统一参考。")
    add_heading(doc, "1.2 项目背景", 2)
    add_body(
        doc,
        "本项目面向高校实验室与教务管理场景，解决课程教学、实验室预约、设备借还、耗材申领、教学质量记录和消息通知分散的问题，通过 Web 管理端与微信小程序协同完成业务闭环。",
    )
    add_heading(doc, "1.3 术语定义", 2)
    glossary = [
        ("RBAC", "基于角色的访问控制，系统用于约束菜单和接口权限。"),
        ("JWT", "JSON Web Token，用于登录后的身份认证。"),
        ("实验任务", "课程教学过程中形成的实验教学安排与执行载体。"),
        ("预约", "用户对实验室、场地或设备资源的申请与审批过程。"),
    ]
    add_table(doc, ["术语", "解释"], glossary, [1400, 8000], size=10)
    add_heading(doc, "1.4 参考资料", 2)
    add_number(doc, "项目 README、后端 API 文档、数据库初始化脚本与前端/小程序代码。")
    add_number(doc, "PRD 撰写指南: https://blog.csdn.net/terry198608/article/details/54708393")
    add_number(doc, "软件需求说明示例: https://www.cnblogs.com/Metwox/p/8034852.html")
    add_number(doc, "软件需求说明示例: https://www.cnblogs.com/huoxin/p/8855515.html")

    add_heading(doc, "2. 总体描述", 1)
    add_heading(doc, "2.1 产品概述", 2)
    add_body(
        doc,
        "系统采用前后端分离架构：管理端使用 Vue 3 + TypeScript + Element Plus，后端使用 Egg.js + TypeScript + JWT + MySQL，小程序端使用微信原生页面承载教师、学生和管理员的移动业务。",
    )
    add_heading(doc, "2.2 用户类与特征", 2)
    user_rows = [
        ("系统管理员", "负责用户、角色、菜单、权限、系统配置、日志及全局审批。"),
        ("教务/实验室管理员", "负责课程、学期、场馆、实验任务、预约、设备和耗材等维护。"),
        ("教师", "负责课程排课、实验申请、预约、签到签退、报告提交和教学管理。"),
        ("学生", "负责课程查看、实验室预约、签到、设备借用、耗材申请和个人信息维护。"),
        ("实验技术人员", "负责设备维护、耗材出入库、实验资源支持和现场保障。"),
    ]
    add_table(doc, ["角色", "特征与核心诉求"], user_rows, [1700, 7700], size=10)
    add_heading(doc, "2.3 运行环境", 2)
    env_rows = [
        ("客户端", "Chrome 90+ 浏览器、微信开发者工具、微信客户端。"),
        ("服务器端", "Node.js 18+，Egg.js 应用服务，端口 7001。"),
        ("数据库", "MySQL 5.7+，项目同时提供 SQLite 初始化脚本。"),
        ("开发工具", "Vite、VS Code、MySQL 管理工具、微信开发者工具。"),
    ]
    add_table(doc, ["环境", "要求"], env_rows, [1600, 7800], size=10)
    add_heading(doc, "2.4 假设与依赖", 2)
    add_bullet(doc, "假设校园网与服务器网络保持可用，Web 端和小程序可正常访问后端 API。")
    add_bullet(doc, "依赖 MySQL 数据库、JWT 认证、浏览器运行环境以及微信小程序运行环境。")
    add_bullet(doc, "依赖项目中已有的初始化数据、系统配置项、导出能力和日志记录能力。")

    add_heading(doc, "3. 功能需求", 1)
    add_body(doc, "以下按核心模块拆分需求项，每个需求均包含描述、输入、处理逻辑、输出和验收标准。")

    functional_specs = [
        (
            "用户登录与认证",
            "FR-01",
            "高",
            "支持用户使用账号密码登录系统并获取身份令牌。",
            "用户名、密码、登录操作。",
            [
                "校验用户名和密码是否为空。",
                "根据用户名读取用户状态，校验账号是否启用。",
                "使用 bcrypt 校验密码是否正确，成功后签发 JWT Token。",
                "记录登录日志并返回用户基础信息、角色、权限与菜单。"
            ],
            "返回登录成功结果、Token 以及用户可访问资源。",
            [
                "空用户名或空密码时提示不能为空。",
                "密码错误或账号禁用时提示用户名或密码错误。",
                "登录成功后可正常访问需要认证的接口。"
            ],
        ),
        (
            "系统基础管理",
            "FR-02",
            "高",
            "支持用户、角色、菜单、权限、机构、部门、系统配置与操作日志的管理。",
            "基础数据维护操作、增删改查请求。",
            [
                "管理员在后台维护基础信息。",
                "角色通过菜单权限和 API 权限控制授权范围。",
                "系统记录关键操作日志并支持查询。",
                "系统配置支持按业务项动态调整。"
            ],
            "基础管理数据被持久化并能在前端界面中查询展示。",
            [
                "无权限访问时返回 403。",
                "删除被引用数据时应阻止或提示关联关系。",
                "配置修改后应立即对后续业务生效。"
            ],
        ),
        (
            "教学信息管理",
            "FR-03",
            "高",
            "支持课程、学期、校历、专业、班级、教学任务和节次管理。",
            "课程信息、学期信息、班级信息、教学安排、节次配置。",
            [
                "维护课程、学期、专业和班级等基础教学数据。",
                "创建教学任务并绑定课程、班级、教师和周次范围。",
                "维护校历和节次，支持后续排课与预约使用。",
                "保证任务、课程和班级之间的数据一致性。"
            ],
            "教学基础数据可被预约、排课和统计模块调用。",
            [
                "课程编码重复时应提示冲突。",
                "学期起止日期和节次配置应合法。",
                "关联数据缺失时禁止提交。"
            ],
        ),
        (
            "场馆信息管理",
            "FR-04",
            "高",
            "支持校区、楼宇、房间和楼层平面图管理。",
            "校区信息、楼宇信息、房间属性、平面图文件。",
            [
                "管理员录入校区、楼宇和房间基础资料。",
                "房间记录应包含楼层、容量、用途和设备信息。",
                "楼层平面图用于辅助场地查找和管理。",
                "房间信息应与预约和排课模块联动。"
            ],
            "场馆资源可用于预约、排课与统计展示。",
            [
                "房间编号重复时禁止保存。",
                "删除楼宇前应处理其下属房间数据。",
                "房间容量需满足对应业务要求。"
            ],
        ),
        (
            "实验业务管理",
            "FR-05",
            "高",
            "支持实验教学任务、实验项目库、实验项目开出、教学质量和实训计划管理。",
            "实验任务、项目、开出安排、质量记录和实训计划数据。",
            [
                "维护实验教学任务与课程、专业、班级的关联。",
                "维护实验项目库并配置项目类型和要求。",
                "记录实验项目开出安排与实际执行信息。",
                "记录教学质量和实训计划，为统计分析和导出提供依据。"
            ],
            "形成完整的实验教学业务链条和数据台账。",
            [
                "实验任务关联数据不完整时提示错误。",
                "项目开出安排冲突时应提示重复或时间冲突。",
                "质量记录应支持按任务和时间查询。"
            ],
        ),
        (
            "预约与审批",
            "FR-06",
            "高",
            "支持实验室预约提交、审批、取消和冲突检测。",
            "预约日期、时段、房间、用途、申请人、项目组信息。",
            [
                "用户提交预约申请并选择场地与时间。",
                "后端写入预约记录并置为待审批状态。",
                "管理员审批通过后放行该时段，驳回则释放占用。",
                "系统记录审批意见、状态变化与通知消息。"
            ],
            "预约记录状态正确变更，且结果可在移动端与管理端查询。",
            [
                "时间冲突时应禁止重复预约或明确提示。",
                "取消预约后对应资源应回收。",
                "审批结果应同步到消息中心。"
            ],
        ),
        (
            "签到签退与使用登记",
            "FR-07",
            "高",
            "支持预约后的签到、签退与使用登记。",
            "预约编号、签到码、签到/签退操作、使用信息。",
            [
                "用户在预约当天发起签到。",
                "签到成功后可在预约结束时进行签退。",
                "系统记录实际使用情况并可生成使用登记。",
                "管理端可查看签到、签退和异常状态。"
            ],
            "签到签退数据可追溯，且与预约记录保持关联。",
            [
                "非预约当天不得签到。",
                "未预约或已取消记录不得签到。",
                "重复签到或重复签退应给出明确提示。"
            ],
        ),
        (
            "设备管理",
            "FR-08",
            "高",
            "支持设备档案、借用、续借、归还、维修与报废管理。",
            "设备基础信息、借用申请、续借申请、维修和报废操作。",
            [
                "管理员维护设备档案与状态。",
                "用户提交设备借用申请并经审批后发放。",
                "系统支持续借申请与归还登记。",
                "设备维护、报废和借还日志应完整保存。"
            ],
            "设备生命周期过程完整，状态可查询可追踪。",
            [
                "设备不可用时不得发起借用。",
                "超过最大借用期限应提示超期风险。",
                "归还后设备状态应恢复到可用状态。"
            ],
        ),
        (
            "耗材管理",
            "FR-09",
            "高",
            "支持耗材档案、入库、出库、库存预警和统计。",
            "耗材基础数据、入库单、出库单、库存盘点数据。",
            [
                "管理员维护耗材分类、供应商和基础库存。",
                "入库审批通过后增加库存，出库审批通过后扣减库存。",
                "系统按预警阈值和最小库存自动产生预警。",
                "库存流水与预警信息应支持查询和统计。"
            ],
            "耗材数量变化可追踪，预警信息及时可见。",
            [
                "出库数量不能超过当前可用库存。",
                "库存低于阈值时应触发预警。",
                "盘点差异应记录并可查询。"
            ],
        ),
        (
            "通知与消息",
            "FR-10",
            "中",
            "支持系统通知、审批提醒、预警提醒和消息已读管理。",
            "通知事件、消息内容、接收人、已读状态。",
            [
                "当预约、借还、入库、出库、审批等事件发生时生成通知。",
                "用户可查看未读消息数量和消息列表。",
                "消息支持标记已读，管理员可批量处理。",
                "系统可发送测试通知和业务提醒。"
            ],
            "消息中心可正确展示通知并更新已读状态。",
            [
                "消息应按用户权限隔离。",
                "未读数应与实际列表状态一致。",
                "关键业务完成后应及时产生通知。"
            ],
        ),
        (
            "统计与导出",
            "FR-11",
            "中",
            "支持各类业务统计、数据导出与报表下载。",
            "统计查询条件、导出类型、时间范围。",
            [
                "系统统计预约、排课、实验项目、质量和库存等业务数据。",
                "支持导出教学任务、教学计划、项目统计、质量分析和项目库等文档。",
                "前端和小程序可查看关键统计卡片和列表信息。"
            ],
            "可下载的导出文件和可视化统计结果。",
            [
                "导出数据应与当前筛选条件一致。",
                "无数据时应给出空状态提示。",
                "统计结果应可复核。"
            ],
        ),
    ]

    for idx, spec in enumerate(functional_specs, start=1):
        title_name, fr_id, priority, desc, inputs, steps, output, checks = spec
        add_heading(doc, f"3.{idx} {title_name}", 2)
        add_table(
            doc,
            ["字段", "内容"],
            [
                ("需求编号", fr_id),
                ("优先级", priority),
                ("描述", desc),
                ("输入", inputs),
                ("输出", output),
            ],
            [1600, 7760],
            size=10,
        )
        add_heading(doc, "处理逻辑", 3)
        for step in steps:
            add_number(doc, step)
        add_heading(doc, "验收标准", 3)
        for check in checks:
            add_bullet(doc, check)

    add_heading(doc, "4. 非功能需求", 1)
    nfr_rows = [
        ("性能", "列表查询应支持分页和筛选；核心接口响应应满足日常业务使用需求。"),
        ("安全", "登录使用 JWT，密码采用不可逆哈希，接口访问应进行认证与授权校验。"),
        ("可靠性", "关键业务应具备日志记录、状态回写和消息通知，支持问题追踪。"),
        ("可维护性", "代码按 controller / service / middleware / extend / schedule 分层组织。"),
        ("兼容性", "支持主流浏览器和微信小程序运行环境。"),
        ("可扩展性", "通过资源型 REST 接口和模块化页面结构扩展新业务。"),
    ]
    add_table(doc, ["需求项", "要求"], nfr_rows, [1200, 8160], size=10)

    add_heading(doc, "5. 外部接口与UI设计", 1)
    add_heading(doc, "5.1 用户界面", 2)
    add_body(doc, "整体界面风格采用简洁的业务管理风格，Web 端以表格、卡片和抽屉表单为主，小程序端以移动列表、审批卡片和详情页为主。")
    add_body(doc, "界面需要满足不同角色的入口区分、状态清晰可见、操作路径短、关键按钮明显等要求。")
    add_heading(doc, "5.2 外部接口", 2)
    ext_rows = [
        ("后端 REST API", "Web 管理端和小程序通过 /api/v1 下的接口进行数据交互。"),
        ("MySQL 数据库", "系统持久化用户、教学、场馆、预约、设备、耗材和通知等业务数据。"),
        ("微信小程序运行环境", "移动端业务在微信客户端中运行，依赖小程序框架。"),
        ("导出能力", "系统生成 Word/PDF 或其他格式的业务导出文件。"),
    ]
    add_table(doc, ["接口/环境", "说明"], ext_rows, [1800, 7560 - 1800], size=10)

    add_heading(doc, "6. 附录", 1)
    add_heading(doc, "6.1 数据字典初步定义", 2)
    dict_rows = [
        ("状态值", "1 表示启用/正常，0 表示禁用/停用。"),
        ("审批状态", "pending、approved、rejected、cancelled 等。"),
        ("用户角色", "admin、teacher、student、technician。"),
        ("课程类别", "必修、选修、公选。"),
        ("实验类型", "基础、综合、设计。"),
    ]
    add_table(doc, ["名称", "说明"], dict_rows, [1500, 7860], size=10)
    add_heading(doc, "6.2 待确定问题", 2)
    add_bullet(doc, "是否需要与学校统一身份认证平台做单点登录对接。")
    add_bullet(doc, "是否需要接入短信或企业微信等第三方通知服务。")
    add_bullet(doc, "正式部署时是否需要将文件导出统一为 PDF 或 Word 双格式。")

    add_heading(doc, "修改记录", 1)
    add_table(
        doc,
        ["版本号", "修改日期", "修改内容", "修改人"],
        [("v1.0", date.today().strftime("%Y-%m-%d"), "根据项目源码和参考资料完成初稿", "Codex")],
        [1200, 1800, 4760, 1560],
        size=9.5,
    )
    add_note(doc, "注: 文档为根据项目源码整理的需求规格说明书初稿，后续可根据答辩要求继续补充原型图、用例图和更详细的验收项。")
    return doc


def main():
    out = Path.cwd() / "高校实验室信息管理系统_软件需求规格说明书.docx"
    doc = build_doc()
    doc.save(out)
    print(out)


if __name__ == "__main__":
    main()
