/* Portfolio rule and quality checks. Pure functions over text pulled out of a PDF: no DOM, no network.
   Input: { fileName, fileSize, pages: [{ width, height (points), runs: [{ text, size }], text, links: [url] }] }
   Rule references are to the 2026-27 FIRST Tech Challenge Competition Manual, section 6 (version TU06). */
(function (root) {
  const MB = 1048576;
  const list = a => a.join(', ');
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const words = t => (t.match(/[A-Za-z0-9][A-Za-z0-9'’.-]*/g) || []).length;
  const snippet = (t, i, len) => { const a = Math.max(0, i - 30), b = Math.min(t.length, i + len + 30); return (a ? '…' : '') + t.slice(a, b).replace(/\s+/g, ' ').trim() + (b < t.length ? '…' : ''); };

  // ---------- page size ----------
  const SIZES = [['US Letter', 612, 792], ['A4', 595.3, 841.9]];
  function sizeName(w, h) {
    const s = Math.min(w, h), l = Math.max(w, h);
    const hit = SIZES.find(([, a, b]) => Math.abs(s - a) <= 4 && Math.abs(l - b) <= 4);
    return hit ? hit[0] : null;
  }
  const inches = (w, h) => `${(w / 72).toFixed(2)} x ${(h / 72).toFixed(2)} in`;

  // ---------- awards (manual 6.3). Each criterion lists words that suggest a page addresses it ----------
  const AWARDS = [
    { id: 'think', name: 'Think', ref: '6.3.2', portfolio: 'Required. Must include at least one of 1A to 1D.', criteria: [
      ['1A Engineering process', /\b(engineering (design )?(process|cycle|notebook)|design (process|cycle)|iterat\w+|prototyp\w+|brainstorm\w*|test(ed|ing|s)?|trials?)\b/gi],
      ['1B Lessons learned and applied', /\b(lessons? learned|we learned|learned that|challenges?|problems?|fail(ed|ure|s)?|redesign\w*|improv\w+|solution|solved|fix(ed)?)\b/gi],
      ['1C Comparing choices', /\b(compar\w+|versus|vs\.?|instead of|trade-?offs?|pros|cons|decision matrix|options?|alternatives?|chose|choose|switched (to|from))/gi],
      ['1D Math choices', /\b(math\w*|calculat\w+|equations?|formula\w*|ratios?|torque|rpm|velocity|trigonometry|kinematics?|physics|statistics|data)\b/gi]] },
    { id: 'control', name: 'Control', ref: '6.3.7', portfolio: 'Required. Must include all of 1A to 1C (software, sensors and mechanical control).', criteria: [
      ['1A Control components', /\b(sensors?|encoders?|odometry|imu|gyro\w*|camera|webcam|limelight|apriltags?|color sensor|distance sensor|limit switch|pid\w*|servos?|pinpoint|software|code|road ?runner|pedro ?pathing)\b/gi],
      ['1B Challenge each one solves', /\b(challenge|problem|solves?|solved|so that|in order to|allows? (us|the robot)|prevents?|corrects?|compensat\w+|accura\w+|consisten\w+)\b/gi],
      ['1C Function of each one', /\b(detects?|measures?|tracks?|controls?|moves?|aligns?|locali[sz]\w+|reads?|drives?|used (to|for)|automat\w+|autonomous)\b/gi],
      ['2 Uses external feedback', /\b(feedback|closed[- ]loop|pid\w*|sensors?|encoders?|vision|apriltags?|odometry|locali[sz]\w+)\b/gi]] },
    { id: 'innovate', name: 'Innovate', ref: '6.3.6', portfolio: 'Not required, but judges read it.', criteria: [
      ['1 How the design developed', /\b(cad|prototyp\w+|iterat\w+|version \d|v\d\b|sketch\w*|design(ed)?)\b/gi],
      ['2 Creative or unique design', /\b(unique|creative|innovat\w+|original|novel|custom|3d[- ]print\w*|invent\w+)\b/gi],
      ['3 Stable and reliable', /\b(reliab\w+|consisten\w+|stable|durab\w+|success rate|\d+% of)\b/gi],
      ['4 Reducing risk', /\b(risk\w*|backup|fail-?safe|mitigat\w+|spare)\b/gi]] },
    { id: 'design', name: 'Design', ref: '6.3.8', portfolio: 'Not required, but judges read it.', criteria: [
      ['1 Elegant, efficient, maintainable', /\b(elegan\w+|efficien\w+|simpl\w+|maintain\w+|compact|modular|lightweight|easy to (build|repair|fix|drive))\b/gi],
      ['2 Whole robot or design process', /\b(chassis|drivetrain|whole robot|robot design|intake|cad|design process|mechanisms?)\b/gi],
      ['4 Reasons behind choices', /\b(because|inspir\w+|reason\w*|so that|we chose)\b/gi],
      ['5 Fits game plan', /\b(strateg\w+|game plan|cycles?|scoring|match(es)?)\b/gi]] },
    { id: 'connect', name: 'Connect', ref: '6.3.3', portfolio: 'Not required.', criteria: [
      ['1 Skill goals and steps', /\b(goals?|skills?|train\w+|workshops?|learning plan|professional development)\b/gi],
      ['2 STEM professionals', /\b(mentors?|engineers?|professionals?|industry|network\w*|tour(ed)?|university|college)\b/gi],
      ['3 Engineering community', /\b(collaborat\w+|partner\w*|knowledge shar\w+|guidance|feedback from)\b/gi]] },
    { id: 'reach', name: 'Reach', ref: '6.3.4', portfolio: 'Not required.', criteria: [
      ['1 Outreach objectives and strategy', /\b(outreach|objectives?|strategy|community|FIRST community)\b/gi],
      ['2 Recruiting new people', /\b(recruit\w*|new (team|coach|mentor|volunteer|member)s?|started? (a|an|\d+) (new )?teams?|volunteers?)\b/gi],
      ['3 Ambassador and awareness', /\b(ambassador|awareness|demo(nstration)?s?|booth|presented|fair|festival|library)\b/gi],
      ['4 Media and promotion', /\b(social media|instagram|youtube|tiktok|flyers?|brochures?|website|newsletter|promot\w+)\b/gi]] },
    { id: 'sustain', name: 'Sustain', ref: '6.3.5', portfolio: 'Not required.', criteria: [
      ['1 Long-term plans', /\b(sustain\w+|budget\w*|fundrais\w+|sponsors?|grants?|financ\w+|season (plan|timeline)|timeline|long[- ]term|future seasons?)\b/gi],
      ['2 Tracking progress', /\b(track(ed|ing)? (our )?progress|gantt|milestones?|deadlines?|review(ed)?|measur\w+|schedule|kanban|trello)\b/gi],
      ['3 Leadership and roles', /\b(roles?|captains?|leads?|leadership|responsibilit\w+|onboard\w+|train(ing)? new)\b/gi],
      ['4 Risks and constraints', /\b(risks?|constraints?|limitations?|mitigat\w+|adapt(ed)?|backup plan)\b/gi]] },
  ];

  // ---------- possible full names: a common first name followed by another capitalized word ----------
  const FIRST = new Set(('Aaron Abigail Adam Aditi Aditya Adrian Ahmed Aidan Aiden Aisha Alan Alex Alexa Alexander Alexis Ali Alice Alicia Alina Allison Alyssa Amanda Amber Amelia Amir Amy Ana Ananya Andre Andrea Andrew Angela Anika Anish Anna Anthony Antonio Anya Aria Ariana Arjun Arnav Aryan Ashley Aubrey Audrey Austin Ava Avery Ayaan Ayesha Bella Benjamin Bethany Blake Brandon Brayden Brian Brianna Brittany Brooke Bryan Caleb Cameron Camila Carlos Caroline Carson Carter Catherine Chad Charles Charlotte Chase Chloe Chris Christian Christina Christopher Claire Cole Colin Connor Cooper Courtney Daniel Daniela Danielle David Dawson Dean Derek Destiny Devin Diana Diego Dominic Dylan Edward Eleanor Elena Eli Elijah Elizabeth Ella Ellie Emily Emma Eric Erica Erin Ethan Eva Evan Evelyn Fatima Felix Fernando Gabriel Gabriella Gavin Genevieve George Gianna Gwen Hailey Hannah Harper Harrison Hayden Hazel Heather Henry Hudson Hunter Ian Ibrahim Isaac Isabel Isabella Isaiah Ishaan Jace Jack Jackson Jacob Jada Jaden Jake James Jared Jasmine Jason Javier Jayden Jeffrey Jenna Jennifer Jeremiah Jeremy Jesse Jessica Jillian Joanna Joel John Jonah Jonathan Jordan Jose Joseph Joshua Josiah Juan Julia Julian Juliana Justin Kaitlyn Karen Karina Karthik Kate Katelyn Katherine Kathryn Katie Kayla Keira Keith Kelly Kendall Kennedy Kevin Kiara Kimberly Kyle Kylie Landon Laura Lauren Leah Leo Levi Liam Lillian Lily Linda Lisa Logan London Lucas Lucy Luis Luke Lydia Mackenzie Madeline Madison Maggie Mahir Makayla Malik Manuel Marcus Margaret Maria Mariana Marissa Mary Mason Mateo Matthew Maya Megan Meghan Melanie Melissa Mia Michael Michelle Miguel Mila Miles Molly Mohammad Mohamed Muhammad Nadia Naomi Natalia Natalie Nathan Nathaniel Neha Nicholas Nicole Nikhil Nina Noah Nolan Nora Oliver Olivia Omar Owen Paige Parker Patrick Paul Peter Peyton Pranav Priya Rachel Rahul Raj Rebecca Reese Riley Rithvik Robert Rohan Rohit Ronan Rosa Rose Rowan Ruby Ryan Rylee Sadie Sahil Samantha Samuel Sanjay Sara Sarah Savannah Sean Sebastian Serena Seth Shane Shreya Siddharth Sienna Sofia Sophia Sophie Spencer Stella Stephanie Stephen Steven Suhani Sydney Tanvi Tara Taylor Teagan Tessa Theodore Thomas Tiffany Timothy Trevor Trinity Tristan Tyler Vanessa Varun Victor Victoria Vihaan Vikram Vincent Violet Vivian Wesley William Willow Wyatt Xavier Yash Zachary Zara Zoe Zoey').split(' '));
  const NOT_LAST = new Set('And Or The A An Of In On At To For With From By Is Was Are Our We Team Robot Lead Leader Captain Co Coach Mentor Build Builder Design Designer Code Coder Programmer Programming Software Hardware Driver Outreach Business Marketing Media Member Year Grade Award Awards Season Meet League Tournament Qualifier Championship Engineering Portfolio Notebook Center School High Middle Academy Robotics Foundation Library Park Drive Street Road Avenue County City University College Inc Company Labs Lab Control Think Connect Reach Sustain Innovate Inspire Alliance Period Auto Teleop Drivetrain Intake Outtake Arm Claw Slide Slides Motor Servo Sensor Camera Gear Wheel Chassis Path Pathing Runner Version Test Testing Data Math Goal Goals Plan Progress Challenge Solution Strategy Impact Community Tech First Gracious Professionalism Core Values Kickoff Summer Spring Fall Winter Club Scouts Fair Festival Day Night Week Month Kamen Flowers Has Will Can Also Then This That These Those As But So If When While After Before Not No Joined Helps Helped Leads Works Manages Focuses Likes Loves Plays Since Age Role Roles Bio About Contents Table Page Section Summary Overview'.split(' '));

  const AI_TOOL = /\b(ChatGPT|GPT-?\d[\w.]*|OpenAI|Gemini|Claude|Copilot|Grok|Perplexity|Midjourney|DALL-?E|Grammarly|QuillBot|Llama|DeepSeek|generative AI|AI tools?|artificial intelligence)\b/i;
  const CREDIT = /\b(portfolio|document|text|content|writing)?\s*(was\s+)?(created|made|written|composed|edited|developed|proofread|drafted|assisted|refined)\s+(in part\s+)?(by|with|using)\b[^.\n]{0,90}?\b(ChatGPT|GPT|Gemini|Claude|Copilot|Grok|Perplexity|Grammarly|QuillBot|AI)\b/i;

  function analyze(doc) {
    const pages = doc.pages, total = pages.length, LAST = 16;
    const rules = [];
    // status: pass | check | fail | na (could not be checked)
    const add = (id, title, ref, status, summary, details, note) => rules.push({ id, title, ref, status, summary, details: details || [], note: note || '' });
    const wc = pages.map(p => words(p.text));
    const thin = wc.map((n, i) => (n < 15 ? i + 1 : 0)).filter(Boolean);
    const readable = wc.reduce((a, n) => a + n, 0);
    const noText = readable < 20 * total && thin.length > total / 2;
    const textNote = thin.length ? `Little or no selectable text on page ${list(thin)}. Text inside images cannot be checked.` : '';

    // page count
    const content = Math.max(0, total - 1), over = pages.map((_, i) => i + 1).filter(n => n > LAST);
    add('pages', 'Page count', 'A201 A-B', total > LAST ? 'fail' : total < 2 ? 'check' : 'pass',
      `${plural(total, 'page')}: 1 cover + ${content} content (limit 15).`,
      total > LAST ? [`Judges will not review page${over.length > 1 ? 's' : ''} ${list(over)}.`] : total < 2 ? ['Page 1 is treated as the cover, so there is no content page.'] : [],
      'Page 1 is assumed to be the cover page.');

    // cover
    const cover = pages[0] ? pages[0].text : '';
    const number = (cover.match(/\b\d{1,5}\b/g) || []).find(n => !/^20[1-3]\d$/.test(n));
    const coverIssues = [];
    if (!number) coverIssues.push('No team number was found in the text of page 1. It must include it (if it is part of an image, confirm by eye).');
    if (wc[0] > 150) coverIssues.push(`Page 1 has ${wc[0]} words. Judges do not use anything on the cover to evaluate awards, so move real content to a later page.`);
    add('cover', 'Cover page', 'A201 A', coverIssues.length ? 'check' : 'pass', number ? `Page 1 shows the number ${number}.` : 'Team number not found on page 1.', coverIssues,
      'Teams who forget a cover page may be disqualified from judging if judges cannot tell which team the portfolio belongs to.');

    // page size
    const bad = [];
    pages.forEach((p, i) => { if (!sizeName(p.width, p.height)) bad.push(`Page ${i + 1}: ${inches(p.width, p.height)}`); });
    const used = [...new Set(pages.map(p => sizeName(p.width, p.height)).filter(Boolean))];
    add('size', 'Page size', 'A201 C', bad.length ? 'fail' : 'pass', bad.length ? `${plural(bad.length, 'page')} not US Letter or A4.` : `All pages are ${list(used)}.`, bad,
      'Portfolios may use only US Letter (8.5 x 11 in) or A4 pages. Set the page size in your design tool before exporting.');

    // file size
    const mb = doc.fileSize / MB;
    add('file', 'File size', 'A201 D', doc.fileSize < 15e6 ? 'pass' : doc.fileSize < 15 * MB ? 'check' : 'fail', `${mb.toFixed(mb < 1 ? 2 : 1)} MB (must be under 15 MB if submitted digitally).`,
      doc.fileSize >= 15e6 ? ['Compress images, or export at a lower image quality.'] : []);

    // small text
    let smallest = null; const small = [];
    pages.forEach((p, i) => {
      // on an oversized page, judge the size it would have after shrinking onto Letter paper
      const fit = sizeName(p.width, p.height) ? 1 : Math.min(1, 612 / Math.min(p.width, p.height), 792 / Math.max(p.width, p.height));
      const runs = p.runs.filter(r => (r.text.match(/[A-Za-z0-9]/g) || []).length >= 3 && r.size > 0.5).map(r => ({ text: r.text.trim(), size: r.size * fit }));
      runs.forEach(r => { if (!smallest || r.size < smallest.size) smallest = { size: r.size, page: i + 1, text: r.text }; });
      const tiny = runs.filter(r => r.size < 9.9);
      if (!tiny.length) return;
      const min = tiny.reduce((a, r) => (r.size < a.size ? r : a));
      small.push({ page: i + 1, min: min.size, sample: min.text.slice(0, 70), chars: tiny.reduce((a, r) => a + r.text.length, 0) });
    });
    add('font', 'Text under 10 pt', 'A201 (readability)', noText || !smallest ? 'na' : small.length ? 'check' : 'pass',
      !smallest ? 'No selectable text to measure.' : small.length ? `${plural(small.length, 'page')} with small text. Smallest is about ${smallest.size.toFixed(1)} pt.` : `Smallest text found is about ${smallest.size.toFixed(1)} pt.`,
      small.map(s => `Page ${s.page}: down to about ${s.min.toFixed(1)} pt (${plural(s.chars, 'character')} under 10 pt), for example "${s.sample}"`),
      'Sizes are estimates from the PDF text layer. The manual says to avoid fonts under 10 pt and low-contrast text on images. Contrast and text inside pictures are not checked: try the WebAIM Contrast Checker. ' + textNote);

    // links
    const links = [];
    const LINK = /(https?:\/\/[^\s)\]]+|www\.[^\s)\]]+|(?<![@\w.-])[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|org|net|io|edu|gg|be|app|dev)\b(\/[^\s)\]]*)?|\bQR\b|\bscan (me|here|to)\b|\bscan (this|the) (qr|code)\b|\b(watch|see|view) (our|the) (full )?(video|reel)\b|\bclick (here|the link)\b|\blink in\b)/gi;
    pages.forEach((p, i) => {
      // Code.org is usually the name of an organization, not a link
      const found = new Set((p.text.match(LINK) || []).map(s => s.replace(/[.,;:]+$/, '')).filter(s => !/^code\.org$/i.test(s)));
      (p.links || []).forEach(u => { if (!/^mailto:/i.test(u) && ![...found].some(f => u.toLowerCase().includes(f.toLowerCase()))) found.add(u); });
      if (found.size) links.push(`Page ${i + 1}: ${list([...found].slice(0, 6))}${found.size > 6 ? ` and ${found.size - 6} more` : ''}`);
    });
    add('links', 'Links, QR codes and videos', 'A201 (note)', links.length ? 'check' : noText ? 'na' : 'pass', links.length ? `Found on ${plural(links.length, 'page')}.` : 'None found.', links,
      'Judges will not click links, websites or videos. Put what you want them to see directly on the page. A QR code that is only a picture cannot be detected here.');

    // dates
    const dates = [], history = [];
    pages.forEach((p, i) => {
      if (i === 0) return;
      const t = p.text, re = /\b(20[0-2]\d)(\s?[-–\/]\s?(20)?\d\d)?\b/g; let m, n = 0;
      while ((m = re.exec(t))) {
        const year = +m[1]; if (year >= 2026 || year < 2000) continue;
        if (/(team|#|no\.)\s*$/i.test(t.slice(Math.max(0, m.index - 8), m.index))) continue;
        // a number such as "2000 RPM" or "$2,020" is not a year
        if (!m[2] && (/[$\d][,.]?$/.test(t.slice(Math.max(0, m.index - 2), m.index)) || /^\s?(rpm|ticks?|mm|cm|in\b|inch|g\b|grams?|lbs?|pts?|points|people|students|hours|views|mah|hz|ms\b|\+|x\b|%)/i.test(t.slice(m.index + 4)))) continue;
        const near = t.slice(Math.max(0, m.index - 45), m.index + m[0].length + 25);
        const line = `Page ${i + 1}: "${snippet(t, m.index, m[0].length)}"`;
        if (/\b(since|founded|established|est\.|started|rookie|history|began|joined)\b/i.test(near)) history.push(line);
        else if (n++ < 4) dates.push(line);
      }
    });
    add('dates', 'Dates before 2026', 'A201 E', dates.length ? 'check' : noText ? 'na' : 'pass',
      dates.length ? `${plural(dates.length, 'mention')} to review.` : 'No earlier dates that need review.',
      dates.concat(history.map(h => 'Looks like team history: ' + h)),
      'A201 E: portfolios must only include progress, challenges and accomplishments since January 1, 2026. Referencing previous seasons to show growth is allowed, but the emphasis must be on the current season. Check that older items are only there as background.');

    // privacy
    const people = new Map(), contacts = [];
    pages.forEach((p, i) => {
      const t = p.text;
      const re = /\b([A-Z][a-z]+)[ \u00a0]+([A-Z][a-z]*[A-Z]?[a-z]+(?:-[A-Z][a-z]+)?)(?![\w'’])/g; let m;
      while ((m = re.exec(t))) {
        const [whole, first, last] = m;
        const title = /\b(Mr|Mrs|Ms|Dr|Coach|Mentor)\.?\s+$/.test(t.slice(Math.max(0, m.index - 8), m.index));
        if ((!FIRST.has(first) && !title) || NOT_LAST.has(last) || NOT_LAST.has(first) || (FIRST.has(last) && !title)) { re.lastIndex = m.index + first.length; continue; }
        const e = people.get(whole) || { suggest: `${first} ${last[0]}.`, pages: new Set() };
        e.pages.add(i + 1); people.set(whole, e);
      }
      const mail = t.match(/[\w.+-]+@[\w-]+\.[\w.-]*\w/g); if (mail) contacts.push(`Page ${i + 1}: email address ${list([...new Set(mail)])}`);
      const phone = t.match(/(?<!\d)\(?\d{3}\)?[-. ]\d{3}[-.]\d{4}(?!\d)/g); if (phone) contacts.push(`Page ${i + 1}: possible phone number ${list([...new Set(phone)])}`);
    });
    add('privacy', 'Full names and personal info', 'A201 (privacy)', people.size || contacts.length ? 'check' : noText ? 'na' : 'pass',
      people.size || contacts.length ? `${plural(people.size, 'possible full name')}${contacts.length ? `, ${plural(contacts.length, 'contact detail')}` : ''}.` : 'No likely full names found.',
      [...people].map(([name, e]) => `"${name}" on page ${list([...e.pages])}. If this is a person, write "${e.suggest}"`).concat(contacts),
      'Full names must not be disclosed: use first names and last initials. This is a guess based on common first names. It will miss many names and can flag things that are not people, so proofread every page yourself.');

    // AI credit
    let creditPage = 0, aiPage = 0;
    pages.forEach((p, i) => { const t = p.text.replace(/\s+/g, ' '); if (!creditPage && CREDIT.test(t)) creditPage = i + 1; if (!aiPage && AI_TOOL.test(t)) aiPage = i + 1; });
    add('ai', 'AI credit line', 'A201 (note)', creditPage ? 'pass' : noText ? 'na' : 'check',
      creditPage ? `A credit line was found on page ${creditPage}.` : aiPage ? `AI is mentioned on page ${aiPage}, but no credit line was found.` : 'No AI credit line found. Fine only if you used no AI.',
      creditPage ? [] : ['If AI or research aids helped write this portfolio, add a footnote or endnote such as "Portfolio created by Team XXXXX and ChatGPT".'],
      'Teams may use AI and research aids if they respect intellectual property rights and include a footnote or endnote credit.');

    // text density (our own rule of thumb)
    const heavy = wc.map((n, i) => (n > 500 ? `Page ${i + 1}: ${n} words` : '')).filter(Boolean);
    add('density', 'Easy to read', '6.3.2 item 2', noText ? 'na' : heavy.length ? 'check' : 'pass', heavy.length ? `${plural(heavy.length, 'text-heavy page')}.` : 'No page is over 500 words.', heavy,
      'The Think Award encourages information that is easy to read and find. The 500-word line is our rule of thumb, not a FIRST rule.');

    // award coverage: content pages that judges will actually read
    const awards = AWARDS.map(a => {
      const perPage = pages.map((p, i) => {
        if (i === 0 || i >= LAST) return null;
        const t = p.text.replace(/\s+/g, ' ');
        const hits = a.criteria.map(([, re]) => [...new Set((t.match(re) || []).map(s => s.toLowerCase()))]);
        return { hits, all: [...new Set(hits.flat())] };
      });
      return {
        id: a.id, name: a.name, ref: a.ref, portfolio: a.portfolio,
        // strength of each page: 0 nothing, 1 a mention, 2 several different keywords
        grid: perPage.map(x => (!x ? 0 : x.all.length >= 5 ? 2 : x.all.length >= 3 ? 1 : 0)),
        criteria: a.criteria.map(([label], c) => ({ label, pages: perPage.map((x, i) => (x && x.hits[c].length >= 2 ? i + 1 : 0)).filter(Boolean), words: [...new Set(perPage.flatMap(x => (x ? x.hits[c] : [])))].slice(0, 6) })),
      };
    });
    const count = s => rules.filter(r => r.status === s).length;
    return { fileName: doc.fileName, totalPages: total, wordCounts: wc, noText, thin, rules, awards, counts: { pass: count('pass'), check: count('check'), fail: count('fail'), na: count('na') } };
  }

  const STATUS = { pass: 'PASS', check: 'CHECK', fail: 'FAIL', na: 'NOT CHECKED' };
  function report(r) {
    const out = ['FTC PORTFOLIO CHECK', `File: ${r.fileName}`, `${r.totalPages} pages. ${r.counts.fail} fail, ${r.counts.check} to check, ${r.counts.pass} pass${r.counts.na ? `, ${r.counts.na} not checked` : ''}.`,
      'Automated guidance only. It is not judging and not an official FIRST tool. Read the Competition Manual.', ''];
    r.rules.forEach(x => { out.push(`[${STATUS[x.status]}] ${x.title} (${x.ref}): ${x.summary}`); x.details.forEach(d => out.push('    - ' + d)); });
    out.push('', 'AWARD COVERAGE (keyword based)');
    r.awards.forEach(a => { out.push(`${a.name} Award (${a.ref}). Portfolio: ${a.portfolio}`); a.criteria.forEach(c => out.push(`    ${c.label}: ${c.pages.length ? 'pages ' + list(c.pages) : 'not spotted'}`)); });
    out.push('', 'Words per page: ' + r.wordCounts.map((n, i) => `p${i + 1}=${n}`).join(' '), '', 'Checks not automated: color contrast, text inside images, photo permissions, intellectual property.');
    return out.join('\n');
  }
  const api = { analyze, report, AWARDS, STATUS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTCCheck = api;
})(typeof window !== 'undefined' ? window : this);
