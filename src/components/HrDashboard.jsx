import React, { useState } from 'react';
import { Alert, Button, Card, DatePicker, Drawer, Segmented, Select, Space, Table, Tag } from 'antd';
import { ApartmentOutlined, RightOutlined, TeamOutlined, UserAddOutlined, UserDeleteOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import ReactECharts from 'echarts-for-react';
import { asOf, dimensions, periodReport, presetPeriod, trendReports } from '../data/hrDashboardDemo';
import { distributionSnapshot } from '../data/hrDistributionSnapshot';
import './hr-dashboard.css';

const colors = ['#376bd8', '#13a296', '#9271c8', '#eeae58', '#7198bd', '#bc798d', '#879342'];
const ink = '#65758b';
const dateFormat = 'YYYY-MM-DD';
const periodChoices = ['自定义日期', '今天', '本周', '本月', '本年', '全部日期'];
const shortDate = label => label.length === 7 ? Number(label.slice(-2)) + '月' : label.slice(5);
const trendAxis = buckets => ({ ...categoryAxis(buckets.map(bucket => bucket.label)),
  axisLabel: { color: ink, interval: 'auto', hideOverlap: true, formatter: shortDate } });
const chartStyle = { height: 225, width: '100%' };
const chartDefaults = { animation: false, textStyle: { fontFamily: 'Inter, Microsoft YaHei, sans-serif', color: ink },
  tooltip: { trigger: 'axis', confine: true, valueFormatter: value => value + ' 人' } };
const numberAxis = { type: 'value', minInterval: 1, splitNumber: 4, axisLabel: { color: ink },
  splitLine: { lineStyle: { type: 'dashed', color: '#e4eaf3' } } };
const categoryAxis = labels => ({ type: 'category', data: labels, axisTick: { show: false },
  axisLine: { lineStyle: { color: '#d8e1ed' } }, axisLabel: { color: ink, interval: 0 } });

function SnapshotDistribution({ dimension }) {
  const [detail, setDetail] = useState(null);
  const label = dimensions[dimension];
  const rows = [...distributionSnapshot[dimension]].sort((a, b) => b.value - a.value);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const percent = value => (100 * value / total).toFixed(2) + '%';
  const shown = rows.length <= 7 ? rows : rows.slice(0, 5);
  const remaining = rows.slice(shown.length);
  const otherLabel = '其余 ' + remaining.length + ' 项';
  const slices = remaining.length ? [...shown, { name: otherLabel, value: remaining.reduce((sum, row) => sum + row.value, 0) }] : shown;
  const detailRows = detail === '全部' ? rows : detail === otherLabel ? remaining : rows.filter(row => row.name === detail);
  const option = { ...chartDefaults, color: colors, tooltip: { trigger: 'item', confine: true, formatter: '{b}：{c} 条（{d}%）' },
    series: [{ type: 'pie', radius: '87%', label: { show: false }, itemStyle: { borderColor: '#fff', borderWidth: 1 }, data: slices }] };
  const bar = { ...chartDefaults, tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' }, valueFormatter: n => n.toLocaleString() + ' 条' },
    grid: { left: 48, right: 26, top: 28, bottom: rows.length > 10 ? 106 : 72 },
    xAxis: { ...categoryAxis(rows.map(row => row.name)), axisLabel: { interval: 0, rotate: 36, fontSize: 11, color: ink,
      formatter: name => name.length > 10 ? name.slice(0, 3) + '…' + name.slice(-6) : name } },
    yAxis: numberAxis, dataZoom: rows.length > 10 ? [{ type: 'slider', startValue: 0, endValue: 9, height: 17, bottom: 8, showDetail: false }] : [],
    series: [{ name: '记录数', type: 'bar', barMaxWidth: 30, barMinHeight: 2, data: rows.map(row => row.value),
      itemStyle: { color: colors[0], borderRadius: [3, 3, 0, 0] }, label: { show: true, position: 'top', fontSize: 11, color: ink } }] };
  return <div className="hrd-charts"><Card className="hrd-panel hrd-snapshot">
    <div className="hrd-panel-head"><h3>{label}占比</h3><span>合计 {total.toLocaleString()} 条</span></div>
    <div className="hrd-pie-layout"><ReactECharts option={option} notMerge style={{ height: 220, width: '100%' }} opts={{ renderer: 'svg' }}
      onEvents={{ click: point => { if (point.componentType === 'series') setDetail(point.name); } }}/>
      <div className="hrd-slice-list">{slices.map((row, index) => <button type="button" key={row.name} onClick={() => setDetail(row.name)}>
        <i style={{ background: colors[index % colors.length] }}/><span>{row.name}</span><b>{row.value.toLocaleString()}</b><span>{percent(row.value)}</span>
      </button>)}</div>
    </div>
    <div className="hrd-structure-footer"><span>{dimension === 'department' ? '已排除“已离职”记录' : '包含全部在职状态的记录'}</span>
      <Button type="link" size="small" onClick={() => setDetail('全部')}>查看全部 {rows.length} 项 <RightOutlined/></Button></div>
  </Card>
  <Card className="hrd-panel"><div className="hrd-panel-head"><h3>{label}数量对比</h3><span>共 {rows.length} 类 · 单位：条</span></div>
    <ReactECharts option={bar} notMerge style={{ height: 255 }} opts={{ renderer: 'svg' }}
      onEvents={{ click: point => { if (point.componentType === 'series') setDetail(point.name); } }}/>
  </Card>
    <Drawer title={label + '分布明细'} open={detail !== null} onClose={() => setDetail(null)} size="large">
      <p>2026-11-24 飞书快照 · {detail} · 占比按 {total.toLocaleString()} 条记录计算</p>
      <Table key={detail} rowKey="name" size="small" dataSource={detailRows} columns={[
        { title: label, dataIndex: 'name' }, { title: '记录数', dataIndex: 'value', align: 'right', width: 85 },
        { title: '占比', dataIndex: 'value', key: 'percent', align: 'right', width: 85, render: percent },
      ]} pagination={{ pageSize: 15, showSizeChanger: false, hideOnSinglePage: true }}/>
    </Drawer>
  </div>;
}

function FlowChart({ buckets, onPick }) {
  const option = { ...chartDefaults, color: [colors[0], colors[1]], grid: { left: 35, right: 28, top: 24, bottom: 35 },
    xAxis: trendAxis(buckets), yAxis: numberAxis,
    series: [['入职', 'hired'], ['离职', 'left']].map(([name, key], index) => ({
      name, type: 'line', data: buckets.map(bucket => bucket[key]), symbolSize: 8,
      symbol: index === 0 ? 'circle' : 'diamond', lineStyle: { width: 3, type: index === 0 ? 'solid' : 'dashed' },
    })) };
  return <ReactECharts option={option} notMerge style={chartStyle} opts={{ renderer: 'svg' }}
    onEvents={{ click: point => { if (point.componentType === 'series') onPick(buckets[point.dataIndex], point.seriesName); } }} />;
}

const personColumns = [
  { title: '姓名', dataIndex: 'name', width: 85 }, { title: '员工编号', dataIndex: 'id', width: 112 },
  { title: '部门', dataIndex: 'department', width: 110 }, { title: '岗位', dataIndex: 'job', width: 110 },
  { title: '员工类型', dataIndex: 'staffType', width: 100 },
];
const changeColumns = [
  personColumns[0], { title: '变动类型', dataIndex: 'kind', width: 85, render: kind => <Tag color={kind === '入职' ? 'blue' : 'cyan'}>{kind}</Tag> },
  { title: '变动日期', dataIndex: 'date', width: 115 }, personColumns[2], personColumns[3], personColumns[4], personColumns[1],
  { title: '周期', dataIndex: 'date', width: 90, render: date => date.slice(0, 7) },
  { title: '建档日期', dataIndex: 'created', width: 115 }, { title: '在岗天数¹', dataIndex: 'tenure', width: 88 },
  { title: '离职类型', dataIndex: 'exitType', width: 90 }, { title: '离职原因', dataIndex: 'reason', width: 100 },
];
function Metric({ name, value, note, tone, icon, active, onClick }) {
  return <button type="button" className={'hrd-metric ' + tone + (active ? ' is-active' : '')} onClick={onClick}>
    <span className="hrd-metric-label"><span className="hrd-icon">{icon}</span>{name}</span>
    <span className="hrd-number">{value}<small>人</small></span>
    <span className="hrd-note">{note}<RightOutlined /></span>
  </button>;
}

export default function HrDashboard({ role }) {
  const [period, setPeriod] = useState(() => presetPeriod('本月'));
  const [kind, setKind] = useState('全部');
  const [dimension, setDimension] = useState('department');
  const [rosterOpen, setRosterOpen] = useState(false);
  const [page, setPage] = useState(1);
  const report = React.useMemo(() => periodReport(period.start, period.end), [period.start, period.end]);
  const { buckets, daily } = React.useMemo(() => trendReports(period.start, period.end), [period.start, period.end]);
  const rangeLabel = period.start === period.end ? period.end : period.start + ' 至 ' + period.end;
  const rows = report.changes.filter(event => kind === '全部' || event.kind === kind);
  function selectPeriod(next, filter = '全部') {
    setPeriod(next); setKind(filter); setPage(1); setRosterOpen(false);
  }
  function filterDetails(value) { setKind(value); setPage(1); }
  if (role !== '人事') return <Alert type="info" showIcon title="请切换到人事身份查看公司人事看板" />;
  return <section className="hrd">
    <header className="hrd-header"><div><div className="hrd-title"><h1>人事看板</h1><Tag>人员结构含飞书快照</Tag></div>
      <p>人员结构可查看飞书快照，人数卡、入离职趋势与人员变动明细使用模拟数据。</p></div></header>
    <div className="hrd-period">
      <label>统计期间（模拟数据）<Select aria-label="统计期间" value={period.preset} options={periodChoices.map(value => ({ value, label: value }))}
        onChange={choice => selectPeriod(choice === '自定义日期' ? { ...period, preset: choice } : presetPeriod(choice))}/></label>
      <label>开始日期<DatePicker aria-label="开始日期" format={dateFormat} allowClear={false} value={dayjs(period.start)}
        maxDate={dayjs(period.end)} onChange={date => date && selectPeriod({ ...period, preset: '自定义日期', start: date.format(dateFormat) })}/></label>
      <label>结束日期<DatePicker aria-label="结束日期" format={dateFormat} allowClear={false} value={dayjs(period.end)}
        minDate={dayjs(period.start)} maxDate={dayjs(asOf)} onChange={date => date && selectPeriod({ ...period, preset: '自定义日期', end: date.format(dateFormat) })}/></label>
    </div>
    <div className="hrd-metrics">
      <Metric name={period.end === asOf ? '截至今日在职人数' : '期末在职人数'} value={report.people.length} tone="headcount" icon={<TeamOutlined/>}
        note={'统计时点 ' + report.date} onClick={() => setRosterOpen(true)}/>
      <Metric name={period.preset === '本月' ? '当月入职' : '期间入职'} value={report.hired} tone="hired" icon={<UserAddOutlined/>} active={kind === '入职'}
        note="查看入职明细" onClick={() => filterDetails('入职')}/>
      <Metric name={period.preset === '本月' ? '当月离职' : '期间离职'} value={report.left} tone="left" icon={<UserDeleteOutlined/>} active={kind === '离职'}
        note="查看离职明细" onClick={() => filterDetails('离职')}/>
    </div>
      <Card className="hrd-panel"><div className="hrd-panel-head"><h2>{daily ? '每日入离职趋势' : '月度入离职趋势'}</h2><span>单位 · 人</span></div>
        <div className="hrd-legend"><span><i style={{ background: colors[0] }}/>入职</span><span><i style={{ background: colors[1] }}/>离职</span></div>
        <FlowChart buckets={buckets} onPick={(bucket, type) => selectPeriod({ preset: '自定义日期', start: bucket.start, end: bucket.date }, type)}/>
        <p className="hrd-foot">点击数据点，查看对应期间与类型的变动明细。</p>
      </Card>
    <section className="hrd-structure" id="personnel-structure">
      <div className="hrd-panel-head"><h2>人员结构</h2><Segmented aria-label="结构维度" value={dimension}
        options={Object.entries(dimensions).map(([value, label]) => ({ value, label }))} onChange={setDimension}/></div>
      <p className="hrd-snapshot-date">2026-11-24 飞书真实快照 · 按{dimensions[dimension]}统计</p>
      <SnapshotDistribution key={dimension} dimension={dimension}/>
    </section>
    <Card className="hrd-panel hrd-table"><div className="hrd-panel-head"><div><h2>人员变动明细</h2>
      <p>{rangeLabel} · {kind === '全部' ? '全部变动' : kind} · 共 {rows.length} 条</p></div>
      <Segmented aria-label="变动类型" options={['全部', '入职', '离职']} value={kind} onChange={filterDetails}/></div>
      <Table rowKey={row => row.id + row.kind} columns={changeColumns} dataSource={rows} size="small" scroll={{ x: 1190 }}
        pagination={{ current: page, pageSize: 6, onChange: setPage, showSizeChanger: false, hideOnSinglePage: true }}
        locale={{ emptyText: '所选期间没有此类变动' }}/>
      <p className="hrd-foot">¹ 在岗天数按变动发生日计算，含入职当日。</p>
    </Card>
    <Drawer open={rosterOpen} onClose={() => setRosterOpen(false)} size="large" title={<Space><ApartmentOutlined/>在职人员名单</Space>}>
      <p>{report.date} · 共 {report.people.length} 人</p>
      <Table key={report.date} rowKey="id" columns={personColumns} dataSource={report.people} size="small" scroll={{ x: 520 }} pagination={{ pageSize: 12, showSizeChanger: false }}/>
    </Drawer>
  </section>;
}
