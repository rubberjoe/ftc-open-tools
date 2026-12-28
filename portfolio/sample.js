/* Builds a small made-up portfolio PDF in the browser, with a few problems on purpose.
   Team 00000 and everyone in it are invented. */
(function (root) {
  const PAGES = [
    [[36, 'Sample Robotics', 180], [20, 'FTC Team 00000', 230], [14, 'Engineering Portfolio (made-up example for the checker)', 265]],
    [[20, 'Our engineering process', 80], [12, 'We follow a design cycle: brainstorm, prototype, test and improve.', 120],
      [12, 'We compared a claw intake versus a roller intake. We chose the roller because', 140], [12, 'testing showed it was faster: 18 of 20 trials succeeded, compared to 11 of 20.', 160],
      [12, 'Lessons learned: our first prototype failed when the belt slipped, so we redesigned it.', 180],
      [12, 'Math: we calculated the gear ratio and torque needed before choosing a motor.', 200],
      [12, 'Jordan Rivera leads the build group and keeps our data notebook.', 240], [7, 'This tiny 7 pt caption is hard for judges to read.', 740]],
    [[20, 'Control and sensors', 80], [12, 'Encoders and odometry measure where the robot is so that autonomous is consistent.', 120],
      [12, 'A distance sensor detects the wall and a PID controller corrects our heading.', 140], [12, 'The camera reads AprilTags to align before scoring, which solves a driver problem.', 160],
      [12, 'Watch our video at www.example.com/robot or scan the QR code.', 200], [12, 'In 2024 we placed third at our league tournament.', 220]],
    [[20, 'Outreach and sustainability', 80], [12, 'Our outreach objective is to grow the FIRST community with library demos.', 120],
      [12, 'We recruited two new mentors and one new volunteer this season.', 140], [12, 'Budget, sponsors and a season timeline help us sustain the team.', 160],
      [12, 'Team roles, milestones and a risk list are reviewed every month.', 180], [12, 'Engineers from a local company mentor us and share feedback from industry.', 200]],
  ];
  function build() {
    const esc = s => s.replace(/[\\()]/g, '\\$&');
    const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'], kids = [];
    PAGES.forEach(lines => {
      const stream = lines.map(([size, text, top]) => `BT /F1 ${size} Tf 54 ${792 - top} Td (${esc(text)}) Tj ET`).join('\n');
      const n = objects.length + 1; kids.push(`${n} 0 R`);
      objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${n + 1} 0 R >>`);
      objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    });
    objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
    let out = '%PDF-1.4\n'; const offsets = [];
    objects.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new TextEncoder().encode(out);
  }
  root.FTCSample = { build };
})(window);
