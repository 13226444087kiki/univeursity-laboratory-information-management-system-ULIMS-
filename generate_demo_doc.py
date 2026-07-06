from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.oxml.shared import OxmlElement as SharedOxmlElement


OUTPUT = "lab_demo_script.docx"


def set_font(run, name="Arial", size=11, bold=False, color=None):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:ascii"), name)
    run._element.rPr.rFonts.set(qn("w:hAnsi"), name)
    run.font.size = Pt(size)
    run.font.bold = bold
    if color:
        run.font.color.rgb = RGBColor.from_string(color.replace("#", ""))


def set_paragraph_format(paragraph, before=0, after=8, line=1.15, align=None):
    fmt = paragraph.paragraph_format
    fmt.space_before = Pt(before)
    fmt.space_after = Pt(after)
    fmt.line_spacing = line
    if align is not None:
        paragraph.alignment = align


def add_bullet(document, text, level=0):
    p = document.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = Inches(0.25 + level * 0.25)
    p.paragraph_format.first_line_indent = Inches(-0.25)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    run = p.add_run(text)
    set_font(run)
    return p


def add_number(document, text):
    p = document.add_paragraph(style="List Number")
    p.paragraph_format.left_indent = Inches(0.25)
    p.paragraph_format.first_line_indent = Inches(-0.25)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    run = p.add_run(text)
    set_font(run)
    return p


def add_heading(document, text, level=1):
    p = document.add_paragraph()
    if level == 1:
        p.style = "Heading 1"
        p.paragraph_format.space_before = Pt(16)
        p.paragraph_format.space_after = Pt(6)
        size = 15
        bold = True
    elif level == 2:
        p.style = "Heading 2"
        p.paragraph_format.space_before = Pt(12)
        p.paragraph_format.space_after = Pt(6)
        size = 13
        bold = True
    else:
        p.style = "Heading 3"
        p.paragraph_format.space_before = Pt(10)
        p.paragraph_format.space_after = Pt(4)
        size = 11
        bold = True
    run = p.add_run(text)
    set_font(run, size=size, bold=bold)
    return p


def add_label_paragraph(document, label, text):
    p = document.add_paragraph()
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    run1 = p.add_run(label)
    set_font(run1, bold=True)
    run2 = p.add_run(text)
    set_font(run2)
    return p


doc = Document()
section = doc.sections[0]
section.page_width = Inches(8.5)
section.page_height = Inches(11)
section.top_margin = Inches(1)
section.bottom_margin = Inches(1)
section.left_margin = Inches(1)
section.right_margin = Inches(1)
section.header_distance = Inches(0.5)
section.footer_distance = Inches(0.5)

styles = doc.styles
styles["Normal"].font.name = "Arial"
styles["Normal"]._element.rPr.rFonts.set(qn("w:ascii"), "Arial")
styles["Normal"]._element.rPr.rFonts.set(qn("w:hAnsi"), "Arial")
styles["Normal"].font.size = Pt(11)

for style_name, size in [("Heading 1", 15), ("Heading 2", 13), ("Heading 3", 11)]:
    style = styles[style_name]
    style.font.name = "Arial"
    style._element.rPr.rFonts.set(qn("w:ascii"), "Arial")
    style._element.rPr.rFonts.set(qn("w:hAnsi"), "Arial")
    style.font.size = Pt(size)
    style.font.bold = True
    style.font.color.rgb = RGBColor(0, 0, 0)

title = doc.add_paragraph()
title.alignment = WD_ALIGN_PARAGRAPH.LEFT
title.paragraph_format.space_before = Pt(0)
title.paragraph_format.space_after = Pt(3)
title_run = title.add_run("高校实验室信息管理系统演示展示脚本")
set_font(title_run, size=22, bold=True)

subtitle = doc.add_paragraph()
subtitle.paragraph_format.space_after = Pt(8)
subtitle_run = subtitle.add_run("适用于网页端、小程序端及双端互通效果展示")
set_font(subtitle_run, size=11, color="#555555")

intro = doc.add_paragraph()
intro.paragraph_format.space_after = Pt(10)
intro.paragraph_format.line_spacing = 1.15
intro_run = intro.add_run(
    "说明：本脚本按照学生、教师、管理员三个角色分别展示，再补充网页端与小程序之间的数据同步效果，"
    "可直接用于答辩、汇报或录屏演示。"
)
set_font(intro_run)

add_heading(doc, "一、网页端演示脚本", 1)
add_label_paragraph(doc, "定位：", "网页端主要面向教师和管理员，用于集中管理用户、课程、实验室、设备、耗材和审批流程。")

add_heading(doc, "1. 学生视角说明", 2)
add_number(doc, "先展示登录页，输入学生账号进入系统，让评委看到系统支持多角色登录。")
add_number(doc, "登录后，系统会根据身份自动控制菜单显示范围，学生不能进入管理员专属模块。")
add_number(doc, "这里可以说明：学生端更多在小程序中完成日常操作，网页端主要体现权限隔离与统一后台管理。")

add_heading(doc, "2. 教师视角展示", 2)
add_number(doc, "切换到教师账号后，进入教学相关模块，展示课程、实验任务和授课申请。")
add_number(doc, "打开实验室授课申请页面，说明教师可查看课程名称、期望实验室、申请时间和审批状态。")
add_number(doc, "点击一条待审批记录，演示通过或驳回，并填写审批意见。")
add_number(doc, "强调教师在网页端就能完成课程审批和教学安排确认，流程清晰、操作集中。")

add_heading(doc, "3. 管理员视角展示", 2)
add_number(doc, "切换到管理员账号，先打开后台首页，展示用户总数、角色总数、机构总数和今日操作量。")
add_number(doc, "进入系统管理模块，展示用户管理、角色管理、菜单管理、权限管理、机构管理、部门管理和操作日志。")
add_number(doc, "进入教学管理模块，展示课程、学期、校历、专业、班级、教学任务和节次配置。")
add_number(doc, "进入场馆管理模块，展示校区、楼宇、房间和楼层平面图，说明实验室资源是统一维护的。")
add_number(doc, "进入设备和耗材模块，展示设备借用审批、设备维护、设备报废、耗材入库、耗材出库和审批记录。")

add_heading(doc, "4. 网页端审批重点", 2)
add_bullet(doc, "学生在小程序提交预约或借用申请后，网页端管理员可以直接看到待审批记录。")
add_bullet(doc, "审批时可以查看申请人、时间、实验室或设备信息，并填写审批意见。")
add_bullet(doc, "审批完成后，申请状态会更新，系统消息也会同步记录。")

add_heading(doc, "二、小程序演示脚本", 1)
add_label_paragraph(doc, "定位：", "小程序主要面向学生的日常申请、教师的移动审批，以及管理员的轻量管理和消息提醒。")

add_heading(doc, "1. 学生角色演示", 2)
add_number(doc, "先用学生身份登录小程序，进入首页，介绍首页提供常用入口、通知消息和系统概览。")
add_number(doc, "点击“实验室”页，展示实验室列表和详情，包括开放时间、使用说明和当前状态。")
add_number(doc, "进入预约创建页面，选择实验室、日期和时间段，提交预约申请。")
add_number(doc, "返回预约列表，说明申请已进入审核状态，等待教师或管理员审批。")
add_number(doc, "再进入设备页面，演示设备借用申请，填写用途、时间和数量后提交。")
add_number(doc, "再进入耗材页面，演示耗材申请和记录查询。")
add_number(doc, "最后打开“我的”页面，展示个人信息、我的申请、我的记录和消息通知。")

add_heading(doc, "2. 教师角色演示", 2)
add_number(doc, "切换教师账号后，打开课程页面，展示教师负责的课程列表。")
add_number(doc, "点进课程详情，说明可以查看课程安排、实验内容和相关信息。")
add_number(doc, "进入“申请实验室授课”页面，选择教学任务、填写课程信息、期望实验室和时间后提交。")
add_number(doc, "打开审批中心，展示教师能够处理设备和耗材等相关审批，或者查看自己发起的申请状态。")
add_number(doc, "如项目现场需要，可以补充签到和成绩模块，说明教师还可以在移动端完成课堂管理。")

add_heading(doc, "3. 管理员角色演示", 2)
add_number(doc, "切换管理员账号，进入管理员中心，展示更完整的资源和审批入口。")
add_number(doc, "打开审批中心，统一处理预约、设备、耗材和课程申请。")
add_number(doc, "进入用户管理，展示用户审核、角色分配和黑名单管理。")
add_number(doc, "进入实验室管理，展示实验室基础信息维护。")
add_number(doc, "进入设备管理和耗材管理，展示维修登记、报废登记和库存调整。")
add_number(doc, "强调管理员在移动端也能处理核心事务，实现随时随地管理。")

add_heading(doc, "三、网页端与小程序互通展示", 1)
add_number(doc, "先在小程序中用学生身份提交一条实验室预约申请，状态显示为“待审核”。")
add_number(doc, "切换到网页端管理员后台，刷新后立即能看到这条预约记录。")
add_number(doc, "在网页端点击通过并填写审批意见。")
add_number(doc, "返回小程序查看预约列表，状态已经同步变为“已通过”。")
add_number(doc, "再演示一次设备借用或耗材申请，说明两个端共用同一套后端数据，消息和状态是同步更新的。")
add_number(doc, "最后总结：网页端适合集中管理，小程序适合高频使用，两端共同构成完整的实验室管理闭环。")

add_heading(doc, "四、可直接照读的收尾总结", 1)
closing = doc.add_paragraph()
closing.paragraph_format.space_after = Pt(4)
closing.paragraph_format.line_spacing = 1.15
closing_run = closing.add_run(
    "本系统实现了学生申请、教师审批、管理员统筹管理的完整流程。网页端负责后台配置与统一审批，小程序负责移动端申请、查询和消息提醒，"
    "两端通过同一数据源保持实时同步，体现了实验室管理的规范化、移动化和一体化。"
)
set_font(closing_run)

footer = section.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
f_run = footer.add_run("高校实验室信息管理系统")
set_font(f_run, size=9, color="#666666")

doc.save(OUTPUT)
print(OUTPUT)
