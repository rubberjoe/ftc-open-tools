"""Rebuild the landing page tool grid and the nav on every page from one list.
Run from the repo root: python tools/sync_nav.py"""
import re, glob, os

TOOLS = [
    # group, folder/link, nav label, title, why, steps, button
    ('Match day', 'match-plan/index.html', 'Match Plan', 'Match Plan',
     'Agree on who does what with your partner in 60 seconds.',
     ['Choose your event, your team and your partner (or your next match).', 'Get a one-screen plan for auto, teleop and endgame.', 'Text it to your partner or print it.'], 'Plan a match'),
    ('Match day', 'simulator/index.html', 'Simulator', 'Match Simulator',
     'Predicted scores and win chance from real match data.',
     ['Choose an event and four teams.', 'See where the points come from.', 'Share the link with your drive team.'], 'Open the simulator'),
    ('Match day', 'simulator/index.html?mode=pick', 'Alliance Picker', 'Alliance Picker',
     'Know who to pick before your name is called.',
     ['Choose your event and your team.', 'Every team is ranked by your chance of winning together.', 'Mark teams as taken as picks happen.'], 'Rank partners'),
    ('Match day', 'forecast/index.html', 'Event Forecaster', 'Event Forecaster',
     'Play your whole event thousands of times before it happens.',
     ['See your likely rank and chances of top 4 or captain.', 'Find the matches that matter most for you.', 'Tested against real finished Illinois events.'], 'Forecast an event'),
    ('Match day', 'practice/index.html', 'Practice Match', 'Practice Match',
     'Run a full practice match at home.',
     ['Official period timing with sound cues.', 'Tap to score and time each cycle.', 'History of your practice scores.'], 'Start a practice match'),
    ('Match day', 'pit/index.html', 'Pit Display', 'Pit Display',
     'A full-screen board for your pit TV.',
     ['Next-match countdown with partners and opponents.', 'Ranking, results and a pit checklist.', 'Refreshes itself and works offline.'], 'Open the pit board'),
    ('Robot', 'doctor/index.html', 'Robot Doctor', 'Robot Doctor',
     'Find out why your robot stopped.',
     ['Drop in the Robot Controller log. It never leaves your device.', 'See each op mode run and what went wrong.', 'Get likely causes and the line of code that crashed.'], 'Diagnose a log'),
    ('Robot', 'config/index.html', 'Config Studio', 'Hardware Config Studio',
     'See what is plugged into every port.',
     ['Load your robot configuration or build it port by port.', 'Catch duplicate names and conflicts.', 'Get the Java hardware class and printable hub labels.'], 'Open Config Studio'),
    ('Robot', 'battery/index.html', 'Batteries', 'Battery Tracker',
     'Find weak batteries before they cost a match.',
     ['Print a QR sticker for each battery.', 'Log readings and get a health score.', 'Know which battery goes in next.'], 'Track batteries'),
    ('Robot', 'mechanism/index.html', 'Mechanism Calc', 'Mechanism Calculator',
     'Check a design before you build it.',
     ['Pick a motor and gearing.', 'Get drivetrain speed, arm torque, slide speed or flywheel speed.', 'See the math, ready for your portfolio.'], 'Calculate'),
    ('Robot', 'pid/index.html', 'PID Playground', 'PID Playground',
     'Learn PIDF tuning without breaking anything.',
     ['Tune a simulated flywheel, arm and turn.', 'Watch overshoot, settling and recovery live.', 'Copy the Java loop for your robot.'], 'Start tuning'),
    ('Awards', 'portfolio/index.html', 'Portfolio Checker', 'Portfolio Checker',
     'Find rule problems while you can still fix them.',
     ['Drop in your portfolio PDF. It never leaves your device.', 'Pass, check or fail for the A201 rules, with page numbers.', 'See which pages speak to which award.'], 'Check a portfolio'),
    ('Awards', 'interview/index.html', 'Interview', 'Interview Trainer',
     'Practice the judged interview until it feels easy.',
     ['Mock interviews with timers and 80 questions by award.', 'Rotates who answers so everyone practices.', 'Optional recording that stays on your device.'], 'Practice'),
    ('Awards', 'outreach/index.html', 'Outreach Log', 'Outreach & Hours Log',
     'Prove your outreach with real numbers.',
     ['Log events, hours and people reached.', 'Merge teammates\u2019 logs.', 'Export portfolio-ready tables and charts.'], 'Open the log'),
    ('Awards', 'analytics/index.html', 'Analytics', 'Analytics Kit',
     'Show sponsors and judges real reach numbers, privately.',
     ['Add a small snippet to your team website.', 'Run your own free Cloudflare Worker.', 'No cookies, names or stored IP addresses.'], 'Try the demo'),
]
GROUPS = [('Match day', 'Plan, scout and run your matches.'), ('Robot', 'Keep the robot healthy and tuned.'), ('Awards', 'Portfolio, interview and outreach.')]
NEW = {'forecast', 'practice', 'mechanism', 'match-plan', 'doctor', 'pit', 'config', 'battery', 'pid', 'interview', 'outreach', 'portfolio'}


def nav(prefix, current):
    items = [(prefix + 'index.html', 'Home', current == 'index.html')]
    for g, link, label, *_ in TOOLS:
        cur = (current == link) or (current == link.split('?')[0] and '?' not in link and current != 'simulator/index.html?mode=pick')
        items.append((prefix + link, label, cur))
    out = []
    for href, label, cur in items:
        extra = ''
        if label == 'Simulator': extra = ' data-mode="sim"'
        if label == 'Alliance Picker': extra = ' data-mode="pick"'
        out.append(f'<a href="{href}"{extra}{" aria-current=\"page\"" if cur else ""}>{label}</a>')
    return '<nav aria-label="Main">' + ''.join(out) + '</nav>'


for path in ['index.html', 'analytics/setup.html'] + sorted(glob.glob('*/index.html')):
    path = path.replace('\\', '/')
    if path.startswith(('docs/', 'tools/')): continue
    s = open(path, encoding='utf-8').read()
    prefix = '' if path == 'index.html' else '../'
    new = nav(prefix, path)
    s2, n = re.subn(r'<nav aria-label="Main">.*?</nav>', new, s, count=1, flags=re.S)
    if n:
        open(path, 'w', encoding='utf-8').write(s2)
        print('nav', path)

# landing grid
s = open('index.html', encoding='utf-8').read()
html = []
for g, blurb in GROUPS:
    html.append(f'<h2 class="group">{g}</h2>\n<p class="note">{blurb}</p>\n<div class="grid g3 tools">')
    for gg, link, label, title, why, steps, btn in TOOLS:
        if gg != g: continue
        folder = link.split('/')[0]
        tag = '<p class="tag">New</p>' if folder in NEW else ''
        lis = ''.join(f'<li>{x}</li>' for x in steps)
        html.append(f'  <section class="card feature">{tag}<h3>{title}</h3><p class="why">{why}</p><ol>{lis}</ol><a class="btn gold" href="{link}">{btn}</a></section>')
    html.append('</div>')
block = '<div id="tools">\n' + '\n'.join(html) + '\n</div>'
a = s.index('<div class="grid g2 tools">') if '<div class="grid g2 tools">' in s else s.index('<div id="tools">')
b = s.index('<section style="margin-top:36px">')
s = s[:a] + block + '\n' + s[b:]
s = re.sub(r'No accounts, nothing to install\.( \d+ tools for match day, the robot and the awards\.)?</p>', 'No accounts, nothing to install. %d tools for match day, the robot and the awards.</p>' % len(TOOLS), s, count=1)
if '.g3{' not in s:
    s = s.replace('</style>', '.g3{grid-template-columns:repeat(2,minmax(0,1fr))}@media (max-width:600px){.g3{grid-template-columns:1fr}}\nh2.group{margin:34px 0 2px}#tools .card h3{margin:0 0 6px;font-size:1.15rem}#tools .card{display:flex;flex-direction:column}#tools .card .btn{margin-top:auto;align-self:flex-start}\n</style>', 1)
open('index.html', 'w', encoding='utf-8').write(s)
print('landing ok')
