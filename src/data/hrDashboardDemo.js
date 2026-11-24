import dayjs from 'dayjs';

// A fixed reporting date makes the prototype reproducible on every visit.
export const asOf = '2026-11-24';
export const months = Array.from({ length: 6 }, (_, index) => '2026-' + String(index + 6).padStart(2, '0'));
export const dimensions = { department: '部门', staffType: '员工类型', job: '岗位' };
const positions = [
  ['数据交付部', '数据标注员'], ['数据交付部', '质量专员'], ['产品研发部', '研发工程师'],
  ['项目管理部', '项目经理'], ['人事行政部', '人事专员'], ['客户运营部', '客户运营'],
];
const surnames = Array.from('沈顾陆许林温陈叶周宋方苏江邵程唐');
const givenNames = ['知夏', '嘉言', '星宇', '予安', '清越', '明远', '书宁', '思齐', '景行', '沐晴', '云舒', '亦辰', '允和', '熙然', '若溪', '朗月'];
const types = ['全职', '全职', '在校实习生', '全职', '往届实习生', '实习转全职'];
const isoDay = (month, day) => month + '-' + String(day).padStart(2, '0');
function createStaff() {
  const staff = [];
  const add = (month, day) => {
    const index = staff.length;
    const start = isoDay(month, day);
    const position = [0, 1, 2, 0, 3, 2, 4, 0, 5, 1, 2][index % 11];
    const history = [{ from: start, position, staffType: types[index % types.length] }];
    if (start < '2026-08' && index % 9 === 0) {
      history.push({ from: '2026-08-15', position: (position + 2) % positions.length, staffType: '全职' });
    }
    staff.push({ id: 'DEMO-' + String(index + 1).padStart(4, '0'),
      name: surnames[index % surnames.length] + givenNames[Math.floor(index / surnames.length)],
      start, created: new Date(Date.parse(start) + 86400000).toISOString().slice(0, 10), history });
  };
  for (let i = 0; i < 84; i++) add('2026-05', 1 + i % 25);
  months.forEach((month, index) => {
    const hired = [13, 19, 15, 24, 18, 22][index];
    const left = [5, 8, 6, 9, 12, 7][index];
    for (let i = 0; i < hired; i++) add(month, 1 + (i * 7 + index) % 22);
    const eligible = staff.filter(person => !person.end && person.start < month);
    for (let i = 0; i < left; i++) {
      const pick = eligible.splice((i * 13 + index * 7) % eligible.length, 1)[0];
      pick.end = isoDay(month, 2 + (i * 5 + index) % 21);
      [pick.exitType, pick.reason] = [['主动离职', '个人发展'], ['协议到期', '实习期满'], ['主动离职', '家庭原因']][i % 3];
    }
  });
  return staff;
}

const staff = createStaff();
function assignment(person, date) {
  const point = person.history.filter(item => item.from <= date).at(-1);
  const [department, job] = positions[point.position];
  return { department, job, staffType: point.staffType };
}
function projectPerson(person, date) {
  return { id: person.id, name: person.name, start: person.start, created: person.created, ...assignment(person, date) };
}
export function snapshot(date) {
  return staff.filter(person => person.start <= date && (!person.end || person.end >= date))
    .map(person => projectPerson(person, date));
}
const events = staff.flatMap(person => [
  { kind: '入职', date: person.start }, ...(person.end ? [{ kind: '离职', date: person.end }] : []),
].map(event => ({ ...projectPerson(person, event.date), ...event,
  tenure: (Date.parse(event.date) - Date.parse(person.start)) / 86400000 + 1,
  exitType: event.kind === '离职' ? person.exitType : '—', reason: event.kind === '离职' ? person.reason : '—',
}))).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
const dateFormat = 'YYYY-MM-DD';
export function presetPeriod(preset) {
  const today = dayjs(asOf);
  const starts = {
    今天: asOf,
    本周: today.subtract((today.day() + 6) % 7, 'day').format(dateFormat),
    本月: today.startOf('month').format(dateFormat),
    本年: today.startOf('year').format(dateFormat),
    全部日期: events.at(-1).date,
  };
  return { preset, start: starts[preset], end: asOf };
}
export function periodReport(start, end) {
  const changes = events.filter(event => event.date >= start && event.date <= end);
  return { start, date: end, people: snapshot(end), changes,
    hired: changes.filter(row => row.kind === '入职').length, left: changes.filter(row => row.kind === '离职').length };
}
export function trendReports(start, end) {
  const daily = dayjs(end).diff(dayjs(start), 'day') < 31;
  const buckets = [];
  let cursor = dayjs(start);
  while (cursor.format(dateFormat) <= end) {
    const from = cursor.format(dateFormat);
    const boundary = daily ? from : cursor.endOf('month').format(dateFormat);
    const to = boundary < end ? boundary : end;
    buckets.push({ ...periodReport(from, to), label: daily ? from : from.slice(0, 7) });
    cursor = dayjs(to).add(1, 'day');
  }
  return { daily, buckets };
}
export function groupCounts(people, dimension) {
  return people.reduce((groups, person) => {
    const value = person[dimension] || '未维护';
    groups[value] = (groups[value] || 0) + 1;
    return groups;
  }, {});
}
