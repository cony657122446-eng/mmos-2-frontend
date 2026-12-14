import React from 'react';
import {
  Alert, Badge, Button, Card, Checkbox, Descriptions, Drawer, Empty, Form, Input, Modal,
  Segmented, Select, Space, Steps, Table, Tabs, Tag, Tooltip, message,
} from 'antd';
import { CheckCircleOutlined, EyeOutlined, LinkOutlined, SendOutlined, WarningOutlined } from '@ant-design/icons';
import {
  ENTRY_SOURCE_LABELS, MAX_BATCH_ITEMS, claimExternalFadadaContract, dispatchContractBatch,
  loadContractCenter, preflightBatchDispatch, renderContractPreviewData, subscribeContractCenter,
} from '../data/contractCenter';
import { loadHr } from '../data/hrWorkspace';
import ContractPreviewModal from './ContractPreviewModal';
import { BatchProgressPanel } from './ContractCenterTabs';
import './contract-center.css';

const BATCH_FILL_FIELDS = [
  { value: '合同年限', label: '合同年限（年，改后自动重算结束日）', placeholder: '如 1 或 3' },
  { value: '合同开始日期', label: '合同开始日期（YYYY-MM-DD，改后自动重算结束日）', placeholder: '如 2026-12-15' },
  { value: '试用期月数', label: '试用期月数（0 代表无试用期）', placeholder: '如 3 或 0' },
  { value: '通讯地址', label: '通讯地址', placeholder: '输入统一通讯地址' },
  { value: '转正基本工资', label: '转正基本工资（元/月）', placeholder: '如 8500' },
  { value: '试用期基本工资', label: '试用期基本工资（自动重算大写）', placeholder: '如 6800' },
  { value: '日薪', label: '日薪（元/天）', placeholder: '如 180' },
  { value: '工作地点', label: '工作地点', placeholder: '如 渝-汉国中心' },
];

const QUICK_EDIT_KEYS = ['身份证号', '手机号', '通讯地址', '合同年限', '合同开始日期', '试用期月数', '转正基本工资', '试用期基本工资', '日薪', '时薪'];

export default function BatchContractDispatchDrawer({
  open,
  onClose,
  entrySource,
  initialItems = [], // [{ person_id, onboarding_id?, renewal_id?, name?, employeeNo? }]
  role = '人事',
  onDispatched,
}) {
  const [center, setCenter] = React.useState(() => loadContractCenter());
  React.useEffect(() => subscribeContractCenter(() => setCenter(loadContractCenter())), []);

  const [step, setStep] = React.useState(0);
  const [selectedPeopleItems, setSelectedPeopleItems] = React.useState([]);
  const [selectionMode, setSelectionMode] = React.useState('UNIFIED_TEMPLATE');
  const [unifiedTemplateId, setUnifiedTemplateId] = React.useState('');
  const [templateOverrides, setTemplateOverrides] = React.useState({}); // rowKey -> templateId
  const [switchReasons, setSwitchReasons] = React.useState({}); // rowKey -> reason
  const [fieldOverrides, setFieldOverrides] = React.useState({}); // rowKey -> { [varName]: value }
  const [preflightTab, setPreflightTab] = React.useState('issues');
  const [checkedRowKeys, setCheckedRowKeys] = React.useState([]);
  const [batchFillField, setBatchFillField] = React.useState('合同年限');
  const [batchFillValue, setBatchFillValue] = React.useState('');
  const [skipBlocked, setSkipBlocked] = React.useState(false);
  const [idempotencyKey, setIdempotencyKey] = React.useState('');
  const [dispatchError, setDispatchError] = React.useState('');
  const [createdBatchId, setCreatedBatchId] = React.useState('');
  const [previewData, setPreviewData] = React.useState(null);

  const publishedManualTemplates = React.useMemo(
    () => center.templates.filter(t => t.status === 'PUBLISHED' && t.allow_manual_select !== false),
    [center.templates],
  );

  // Initialize whenever drawer opens
  React.useEffect(() => {
    if (!open) return;
    const hr = loadHr();
    const latestCenter = loadContractCenter();
    setCenter(latestCenter);
    const defaultTpl = latestCenter.templates.find(t => t.status === 'PUBLISHED' && t.allow_manual_select !== false);
    setStep(0);
    setSelectionMode('UNIFIED_TEMPLATE');
    setUnifiedTemplateId(defaultTpl?.id || '');
    setTemplateOverrides({});
    setSwitchReasons({});
    setFieldOverrides({});
    setCheckedRowKeys([]);
    setBatchFillValue('');
    setSkipBlocked(false);
    setDispatchError('');
    setCreatedBatchId('');
    setIdempotencyKey(`idem-${entrySource.toLowerCase()}-${Date.now().toString(36)}`);
    if (initialItems.length) {
      setSelectedPeopleItems(initialItems.slice(0, MAX_BATCH_ITEMS));
    } else if (entrySource === 'CONTRACT_MANAGEMENT') {
      setSelectedPeopleItems(hr.people.filter(p => p.masterCreated).slice(0, 3).map(p => ({ person_id: p.id, name: p.name, employeeNo: p.employeeNo })));
    } else {
      setSelectedPeopleItems([]);
    }
  }, [open, entrySource, initialItems]);

  const hrState = React.useMemo(() => (open ? loadHr() : { people: [], departments: [], positions: [], locations: [] }), [open, createdBatchId]);

  const preflight = React.useMemo(() => {
    if (!open || !selectedPeopleItems.length) return null;
    try {
      return preflightBatchDispatch({
        entry_source: entrySource,
        items: selectedPeopleItems,
        selection_mode: selectionMode,
        template_id: unifiedTemplateId,
        overrides_by_key: fieldOverrides,
        template_overrides_by_key: templateOverrides,
        hrState,
        centerState: center,
      });
    } catch {
      return null;
    }
  }, [open, selectedPeopleItems, entrySource, selectionMode, unifiedTemplateId, fieldOverrides, templateOverrides, hrState, center]);

  React.useEffect(() => {
    if (step === 1 && preflight) {
      setPreflightTab(preflight.issue_count > 0 ? 'issues' : 'ready');
    }
  }, [step]);

  const updateRowField = (rowKey, varName, value) => {
    setFieldOverrides(prev => {
      const nextRow = { ...(prev[rowKey] || {}), [varName]: value };
      // Changing 合同年限 or 合同开始日期 clears explicit 合同结束日期 override so auto-recalculation takes effect (TC-05)
      if (varName === '合同年限' || varName === '合同开始日期') {
        delete nextRow['合同结束日期'];
      }
      if (varName === '试用期月数' || varName === '合同开始日期') {
        delete nextRow['试用期开始日期'];
        delete nextRow['试用期结束日期'];
      }
      return { ...prev, [rowKey]: nextRow };
    });
  };

  const applyBatchFill = () => {
    if (!checkedRowKeys.length) return message.warning('请先在表格中勾选要批量填充的人员');
    if (!String(batchFillValue ?? '').trim()) return message.warning('请填写要批量应用的字段值');
    setFieldOverrides(prev => {
      const next = { ...prev };
      for (const rk of checkedRowKeys) {
        const rowObj = { ...(next[rk] || {}), [batchFillField]: String(batchFillValue).trim() };
        if (batchFillField === '合同年限' || batchFillField === '合同开始日期') delete rowObj['合同结束日期'];
        if (batchFillField === '试用期月数' || batchFillField === '合同开始日期') {
          delete rowObj['试用期开始日期'];
          delete rowObj['试用期结束日期'];
        }
        next[rk] = rowObj;
      }
      return next;
    });
    message.success(`已为 ${checkedRowKeys.length} 人批量填充「${batchFillField}」，联动日期/大写已自动重算（仅存合同快照，不改主库）`);
  };

  const openSinglePreview = row => {
    const tpl = center.templates.find(t => t.id === row.template_id);
    const ver = tpl?.versions?.find(v => v.id === row.template_version_id) || tpl?.versions?.at(-1);
    const entity = center.entities.find(e => e.company_id === row.company_id);
    if (!tpl || !ver) return message.warning('该员工尚未选定有效模板，无法预览');
    setPreviewData(renderContractPreviewData({
      template: tpl,
      version: ver,
      fields: row.resolved_fields,
      entity,
    }));
  };

  const handleDispatch = () => {
    setDispatchError('');
    if (!preflight) return;
    try {
      const payloadItems = preflight.items.map(r => ({
        rowKey: r.rowKey,
        person_id: r.person_id,
        onboarding_id: r.onboarding_id,
        renewal_id: r.renewal_id,
        template_id: r.template_id,
        template_version_id: r.template_version_id,
        field_overrides: fieldOverrides[r.rowKey] || {},
        template_switch_reason: switchReasons[r.rowKey] || '',
      }));
      const res = dispatchContractBatch({
        idempotency_key: idempotencyKey,
        entry_source: entrySource,
        selection_mode: selectionMode,
        default_template_id: selectionMode === 'UNIFIED_TEMPLATE' ? unifiedTemplateId : null,
        skip_blocked: skipBlocked,
        items: payloadItems,
      });
      setCreatedBatchId(res.batch.id);
      setStep(3);
      onDispatched?.(res.batch);
      message.success(`批次 ${res.batch.id} 已发射至合同专用队列`);
    } catch (err) {
      setDispatchError(err.message);
    }
  };

  const readyRows = (preflight?.items || []).filter(r => r.ready);
  const issueRows = (preflight?.items || []).filter(r => !r.ready);
  const visiblePreflightRows = preflightTab === 'ready' ? readyRows : issueRows;

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        size={1180}
        destroyOnHidden
        title={
          <Space wrap>
            <span>批量发合同向导</span>
            <Tag color="blue">入口：{ENTRY_SOURCE_LABELS[entrySource] || entrySource}</Tag>
            <Tag>已选 {selectedPeopleItems.length} 人（上限 {MAX_BATCH_ITEMS}）</Tag>
          </Space>
        }
        extra={
          <Space>
            {step > 0 && step < 3 && <Button onClick={() => setStep(s => s - 1)}>上一步</Button>}
            {step === 0 && (
              <Button
                type="primary"
                disabled={!selectedPeopleItems.length || (selectionMode === 'UNIFIED_TEMPLATE' && !unifiedTemplateId)}
                onClick={() => setStep(1)}
              >下一步：预检与补全</Button>
            )}
            {step === 1 && (
              <Button type="primary" disabled={!preflight} onClick={() => setStep(2)}>下一步：确认发送</Button>
            )}
            {step === 2 && (
              <Button
                type="primary"
                icon={<SendOutlined />}
                disabled={!preflight || preflight.ready_count === 0 || (preflight.issue_count > 0 && !skipBlocked)}
                onClick={handleDispatch}
              >一键批量发送（{preflight?.ready_count || 0} 人）</Button>
            )}
            {step === 3 && <Button type="primary" onClick={onClose}>完成并关闭</Button>}
          </Space>
        }
      >
        <Steps
          current={step}
          style={{ marginBottom: 20 }}
          items={[
            { title: '第 1 步：选模板', description: '统一指定 / 按规则匹配' },
            { title: '第 2 步：预检与补全', description: '自动填词 · 标红补填 · 预览PDF' },
            { title: '第 3 步：确认发送', description: '防重核验 · 跳过阻断选项' },
            { title: '第 4 步：批次进度', description: '实时追踪与事件模拟' },
          ]}
        />

        {/* STEP 1: Select People (for Contract Management) & Select Template */}
        {step === 0 && (
          <Space direction="vertical" style={{ width: '100%' }} size={16}>
            {entrySource === 'CONTRACT_MANAGEMENT' && (
              <Card size="small" title="勾选目标人员（用于补充协议 / 换签 / 补发）">
                <Select
                  mode="multiple"
                  showSearch
                  optionFilterProp="label"
                  style={{ width: '100%' }}
                  placeholder="请选择要发起合同的人员（最多 100 人）"
                  value={selectedPeopleItems.map(i => i.person_id)}
                  onChange={ids => {
                    const next = ids.slice(0, MAX_BATCH_ITEMS).map(id => {
                      const p = hrState.people.find(x => x.id === id);
                      return { person_id: id, name: p?.name || id, employeeNo: p?.employeeNo || '' };
                    });
                    setSelectedPeopleItems(next);
                  }}
                  options={hrState.people.filter(p => p.masterCreated).map(p => ({
                    value: p.id,
                    label: `${p.name} · ${p.employeeNo} · ${p.employeeType}（${center.entities.find(e => e.company_id === (center.personExtras?.[p.id]?.company_id || 'comp-cq-muchen'))?.company_name || ''}）`,
                  }))}
                />
              </Card>
            )}

            <Card size="small" title="选择合同模板模式">
              <Space wrap size={16} style={{ marginBottom: 14 }}>
                <Segmented
                  value={selectionMode}
                  onChange={setSelectionMode}
                  options={[
                    { value: 'UNIFIED_TEMPLATE', label: '统一指定模板（默认）' },
                    { value: 'RULE_MATCHED', label: '按发送规则自动匹配（支持单人改选）' },
                  ]}
                />
                {selectionMode === 'UNIFIED_TEMPLATE' && (
                  <Select
                    style={{ width: 360 }}
                    placeholder="请选择已完成可用（PUBLISHED）的合同模板"
                    value={unifiedTemplateId}
                    onChange={setUnifiedTemplateId}
                    options={publishedManualTemplates.map(t => {
                      const v = t.versions.find(x => x.id === t.current_version_id) || t.versions.at(-1);
                      return { value: t.id, label: `${t.name}（v${v?.version_no || 1} · ${t.contract_type} · ${v?.page_count || 1}页）` };
                    })}
                  />
                )}
              </Space>
              <Alert
                type="info"
                showIcon
                title={selectionMode === 'UNIFIED_TEMPLATE' ? '统一指定模板模式' : '按规则自动匹配模式'}
                description={selectionMode === 'UNIFIED_TEMPLATE'
                  ? '所有已选人员默认使用同一份模板，下方表格仍支持为个别员工临时更换模板并填写换模板原因。'
                  : '按员工签约主体、用工类型、部门（含子部门）、岗位、计薪与薪资自动匹配优先级最高规则；0 条命中时绝不静默乱发，请手动为该员工指定模板。'}
              />
            </Card>

            {preflight && (
              <Card size="small" title={`人员与模板匹配预览（${preflight.total} 人）`}>
                <Table
                  rowKey="rowKey"
                  size="small"
                  pagination={{ pageSize: 8 }}
                  scroll={{ x: 960 }}
                  dataSource={preflight.items}
                  columns={[
                    { title: '人员', width: 150, render: (_, r) => <><strong>{r.person_name}</strong><div className="hr-cell-note">{r.employee_no} · {r.employment_type}</div></> },
                    { title: '签约主体', dataIndex: 'company_name', width: 200 },
                    { title: '命中规则', dataIndex: 'matched_rule_name', width: 180, render: v => v ? <Tag color="green">{v}</Tag> : <Tag>{selectionMode === 'RULE_MATCHED' ? '未命中规则' : '统一指定'}</Tag> },
                    {
                      title: '本次选用模板（支持单人改选）',
                      width: 280,
                      render: (_, r) => (
                        <Select
                          size="small"
                          style={{ width: '100%' }}
                          placeholder="未命中，请手动选模板"
                          value={templateOverrides[r.rowKey] || r.template_id || undefined}
                          onChange={tplId => setTemplateOverrides(prev => ({ ...prev, [r.rowKey]: tplId }))}
                          options={publishedManualTemplates.map(t => ({ value: t.id, label: `${t.name}（${t.contract_type}）` }))}
                        />
                      ),
                    },
                    {
                      title: '单人换模板原因（改选时可选记录）',
                      render: (_, r) => templateOverrides[r.rowKey] ? (
                        <Input
                          size="small"
                          placeholder="填写改选非推荐模板原因"
                          value={switchReasons[r.rowKey] || ''}
                          onChange={e => setSwitchReasons(prev => ({ ...prev, [r.rowKey]: e.target.value }))}
                        />
                      ) : <span className="hr-muted">—</span>,
                    },
                  ]}
                />
              </Card>
            )}
          </Space>
        )}

        {/* STEP 2: Preflight & Inline / Batch Completion + Live PDF Preview */}
        {step === 1 && preflight && (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            <Alert
              type="info"
              showIcon
              title="补填不回写人员主库红线（TC-06）"
              description="以下缺失单元格已标红；在此手填或批量补全的字段仅存入本次合同渲染快照（rendered_fields + manual_override_keys），严禁修改人员主库原档案。修改「合同年限」「合同开始日期」「试用期月数」「试用期基本工资」将实时重算结束日期与财务大写。"
            />

            <div className="cc-batch-fill-bar">
              <strong>批量填充快捷条（已勾选 {checkedRowKeys.length} 人）：</strong>
              <Select
                size="small"
                style={{ width: 290 }}
                value={batchFillField}
                onChange={setBatchFillField}
                options={BATCH_FILL_FIELDS}
              />
              <Input
                size="small"
                style={{ width: 200 }}
                placeholder={BATCH_FILL_FIELDS.find(f => f.value === batchFillField)?.placeholder}
                value={batchFillValue}
                onChange={e => setBatchFillValue(e.target.value)}
              />
              <Button size="small" type="primary" onClick={applyBatchFill}>应用到已选人员</Button>
            </div>

            <Tabs
              activeKey={preflightTab}
              onChange={key => { setPreflightTab(key); setCheckedRowKeys([]); }}
              items={[
                {
                  key: 'ready',
                  label: <Space><CheckCircleOutlined style={{ color: '#16a34a' }} /><span>信息齐全（{preflight.ready_count} 人）</span></Space>,
                },
                {
                  key: 'issues',
                  label: <Space><WarningOutlined style={{ color: '#dc2626' }} /><span>有缺失 / 异常（{preflight.issue_count} 人）</span></Space>,
                },
              ]}
            />

            <Table
              rowKey="rowKey"
              size="small"
              scroll={{ x: 1320 }}
              pagination={{ pageSize: 6 }}
              dataSource={visiblePreflightRows}
              rowSelection={{
                selectedRowKeys: checkedRowKeys,
                onChange: setCheckedRowKeys,
                preserveSelectedRowKeys: true,
              }}
              locale={{ emptyText: <Empty description={preflightTab === 'issues' ? '太棒了，所有人员信息齐全无阻断！' : '暂无信息齐全的人员，请先在「有缺失/异常」页签补全'} /> }}
              columns={[
                {
                  title: '人员 / 模板',
                  fixed: 'left',
                  width: 175,
                  render: (_, r) => (
                    <div>
                      <strong>{r.person_name}</strong> <span className="hr-cell-note">{r.employee_no}</span>
                      <div className="hr-cell-note">{r.template_name || '未选模板'} {r.template_version_no ? `v${r.template_version_no}` : ''}</div>
                      <div className="hr-cell-note">Offer：{r.offer_status}</div>
                    </div>
                  ),
                },
                {
                  title: '阻断原因 / 缺项提示',
                  width: 240,
                  render: (_, r) => (
                    <Space direction="vertical" size={4}>
                      {r.blocking_errors.map((err, i) => <Tag key={i} color="error" style={{ whiteSpace: 'normal' }}>{err}</Tag>)}
                      {r.missing_fields.length > 0 && (
                        <Tag color="warning" style={{ whiteSpace: 'normal' }}>缺少变量：{r.missing_fields.join('、')}</Tag>
                      )}
                      {r.ready && <Tag color="success">预检通过 · 可发射</Tag>}
                      {r.cross_page_seal_enabled && (
                        <Tag color={r.cross_page_seal_applied ? 'red' : 'orange'}>
                          {r.cross_page_seal_applied ? `含骑缝章(${r.page_count}页)` : '单页自动跳过骑缝章'}
                        </Tag>
                      )}
                    </Space>
                  ),
                },
                {
                  title: '合同期限（改年限/开始日自动重算结束日）',
                  width: 280,
                  render: (_, r) => {
                    const f = r.resolved_fields || {};
                    const missingEnd = r.missing_fields.includes('合同结束日期') || r.missing_fields.includes('合同开始日期');
                    return (
                      <div className={missingEnd ? 'cc-cell-missing' : ''}>
                        <Space size={4} style={{ marginBottom: 4 }}>
                          <Input
                            size="small"
                            style={{ width: 72 }}
                            addonAfter="年"
                            value={fieldOverrides[r.rowKey]?.['合同年限'] ?? f['合同年限'] ?? ''}
                            onChange={e => updateRowField(r.rowKey, '合同年限', e.target.value)}
                          />
                          <Input
                            size="small"
                            style={{ width: 132 }}
                            placeholder="YYYY-MM-DD"
                            value={fieldOverrides[r.rowKey]?.['合同开始日期'] ?? f['合同开始日期'] ?? ''}
                            onChange={e => updateRowField(r.rowKey, '合同开始日期', e.target.value)}
                          />
                        </Space>
                        <div style={{ fontSize: 12, color: '#334155' }}>
                          结束日：<strong>{f['合同结束日期'] || '待推算'}</strong>
                          {' · '}试用期 {f['试用期月数'] || '0'} 月（{f['试用期结束日期'] || '无'}）
                        </div>
                      </div>
                    );
                  },
                },
                {
                  title: '薪酬快照（P+A+M / 日薪 / 大写）',
                  width: 250,
                  render: (_, r) => {
                    const f = r.resolved_fields || {};
                    const isDaily = '日薪' in f;
                    const missSal = r.missing_fields.some(k => ['转正基本工资', '试用期基本工资', '日薪', '时薪'].includes(k));
                    return (
                      <div className={missSal ? 'cc-cell-missing' : ''}>
                        {isDaily ? (
                          <Input
                            size="small"
                            addonBefore="日薪"
                            addonAfter="元/天"
                            value={fieldOverrides[r.rowKey]?.['日薪'] ?? f['日薪'] ?? ''}
                            onChange={e => updateRowField(r.rowKey, '日薪', e.target.value)}
                          />
                        ) : (
                          <>
                            <Space size={4} style={{ marginBottom: 4 }}>
                              <Input
                                size="small"
                                style={{ width: 112 }}
                                addonBefore="转正"
                                value={fieldOverrides[r.rowKey]?.['转正基本工资'] ?? f['转正基本工资'] ?? ''}
                                onChange={e => updateRowField(r.rowKey, '转正基本工资', e.target.value)}
                              />
                              <Input
                                size="small"
                                style={{ width: 112 }}
                                addonBefore="试用"
                                value={fieldOverrides[r.rowKey]?.['试用期基本工资'] ?? f['试用期基本工资'] ?? ''}
                                onChange={e => updateRowField(r.rowKey, '试用期基本工资', e.target.value)}
                              />
                            </Space>
                            <div style={{ fontSize: 11, color: '#475569' }}>
                              大写：{f['试用期基本工资大写'] || '—'} ｜ P:{f['P基础底薪'] || '—'} A:{f['A能力补贴'] || '—'} M:{f['M管理责任补贴'] || '—'}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  },
                },
                {
                  title: '身份与联系资料（缺失标红，支持行内补填）',
                  width: 270,
                  render: (_, r) => {
                    const f = r.resolved_fields || {};
                    const editableKeys = QUICK_EDIT_KEYS.filter(k => ['身份证号', '手机号', '通讯地址'].includes(k) && (k in f || r.missing_fields.includes(k)));
                    return (
                      <Space direction="vertical" size={4} style={{ width: '100%' }}>
                        {editableKeys.map(k => {
                          const isMiss = r.missing_fields.includes(k);
                          return (
                            <div key={k} className={isMiss ? 'cc-cell-missing' : ''}>
                              {isMiss && <div className="cc-cell-missing-label">缺失必填：{k}</div>}
                              <Input
                                size="small"
                                addonBefore={k}
                                placeholder={`请补填${k}`}
                                value={fieldOverrides[r.rowKey]?.[k] ?? f[k] ?? ''}
                                onChange={e => updateRowField(r.rowKey, k, e.target.value)}
                              />
                            </div>
                          );
                        })}
                      </Space>
                    );
                  },
                },
                {
                  title: '操作',
                  fixed: 'right',
                  width: 105,
                  render: (_, r) => (
                    <Tooltip title="现场预览该员工实际填词后的 PDF 与签章/骑缝章效果">
                      <Button size="small" type="link" icon={<EyeOutlined />} onClick={() => openSinglePreview(r)}>预览 PDF</Button>
                    </Tooltip>
                  ),
                },
              ]}
            />
          </Space>
        )}

        {/* STEP 3: Final Confirmation */}
        {step === 2 && preflight && (
          <Space direction="vertical" style={{ width: '100%' }} size={16}>
            {dispatchError && <Alert type="error" showIcon title={dispatchError} />}
            <Descriptions bordered size="small" column={2} items={[
              { key: 'entry', label: '发单入口', children: ENTRY_SOURCE_LABELS[entrySource] },
              { key: 'mode', label: '选模板模式', children: selectionMode === 'UNIFIED_TEMPLATE' ? '统一指定模板' : '按规则自动匹配' },
              { key: 'ready', label: '信息齐全可发射', children: <Tag color="success">{preflight.ready_count} 人</Tag> },
              { key: 'issue', label: '缺项 / 阻断人数', children: <Tag color={preflight.issue_count > 0 ? 'error' : 'default'}>{preflight.issue_count} 人</Tag> },
              { key: 'idem', label: '幂等提交键', children: <code>{idempotencyKey}</code> },
              { key: 'queue', label: '目标异步队列', children: 'celery-contract-worker（2路并发 · 阶段A重试 / 阶段B超时转 needs_review 防双发）' },
            ]} />

            {preflight.issue_count > 0 && (
              <Alert
                type="warning"
                showIcon
                title={`当前仍有 ${preflight.issue_count} 人存在缺项或阻断，默认拦截全发`}
                description={
                  <Checkbox checked={skipBlocked} onChange={e => setSkipBlocked(e.target.checked)} style={{ marginTop: 8 }}>
                    <strong>仅发送信息齐全的 {preflight.ready_count} 人，跳过其余 {preflight.issue_count} 人</strong>
                  </Checkbox>
                }
              />
            )}

            <Table
              rowKey="rowKey"
              size="small"
              pagination={false}
              dataSource={preflight.items}
              columns={[
                { title: '人员', render: (_, r) => `${r.person_name} · ${r.employee_no}` },
                { title: '签约主体', dataIndex: 'company_name' },
                { title: '锁定模板与版本', render: (_, r) => r.template_name ? `${r.template_name} (v${r.template_version_no})` : '未选定' },
                { title: '骑缝章', render: (_, r) => r.cross_page_seal_applied ? <Tag color="red">加盖骑缝章</Tag> : r.cross_page_seal_enabled ? <Tag color="orange">单页跳过</Tag> : <Tag>关闭</Tag> },
                {
                  title: '发送决策',
                  render: (_, r) => r.ready
                    ? <Tag color="success">即将发射</Tag>
                    : <Tag color="error">{skipBlocked ? '将跳过（已勾选跳过阻断项）' : '阻断（请返回补全或勾选跳过）'}</Tag>,
                },
              ]}
            />
          </Space>
        )}

        {/* STEP 4: Batch Progress Tracking */}
        {step === 3 && createdBatchId && (
          <BatchProgressPanel batchId={createdBatchId} role={role} />
        )}
      </Drawer>

      <ContractPreviewModal open={!!previewData} preview={previewData} onClose={() => setPreviewData(null)} />
    </>
  );
}

// ===========================================================================
// 外部法大大直签合同「认领归档」弹窗（POST /contracts/claim-external-fadada）
// ===========================================================================

export function ExternalFadadaClaimModal({ open, onClose, onClaimed }) {
  const [form] = Form.useForm();
  const [error, setError] = React.useState('');
  const hrState = React.useMemo(() => (open ? loadHr() : { people: [] }), [open]);
  const center = React.useMemo(() => (open ? loadContractCenter() : { externalFadadaPool: [] }), [open]);

  React.useEffect(() => {
    if (open) {
      setError('');
      form.resetFields();
      form.setFieldsValue({ person_id: 'hr-3', sign_task_id: 'FDD-EXT-20261214-01', reason: '法大大后台直签历史合同认领归档' });
    }
  }, [open, form]);

  const submit = async () => {
    setError('');
    try {
      const vals = await form.validateFields();
      const res = claimExternalFadadaContract(vals);
      message.success(`认领成功：已归档合同 ${res.contract.number}（render_mode=external_claimed）`);
      onClaimed?.(res.contract);
      onClose();
    } catch (err) {
      if (err?.message) setError(err.message);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={submit}
      okText="核验三要素并认领归档"
      width={680}
      title={<Space><LinkOutlined /><span>关联法大大外部合同（认领归档）</span></Space>}
      destroyOnHidden
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 14 }}
        title="外部直签认领三要素硬校验（TC-08）"
        description={
          <div>
            后端调用 <code>get_task_detail</code> 强校验：<strong>① 企业主体一致 + ② 未重复绑定 + ③ 签署人姓名/手机号一致</strong>，全部通过后才建档并接入回调归档。
            <div style={{ marginTop: 6 }}>
              内置可测示例：
              {center.externalFadadaPool.map(e => (
                <Tag key={e.sign_task_id} color="blue" style={{ marginTop: 4, cursor: 'pointer' }} onClick={() => form.setFieldValue('sign_task_id', e.sign_task_id)}>
                  {e.sign_task_id}（{e.signer_name} · {e.company_name.slice(0, 4)}）
                </Tag>
              ))}
            </div>
          </div>
        }
      />
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
      <Form form={form} layout="vertical">
        <Form.Item name="person_id" label="关联员工" rules={[{ required: true, message: '请选择员工' }]}>
          <Select
            showSearch
            optionFilterProp="label"
            options={hrState.people.map(p => ({ value: p.id, label: `${p.name} · ${p.employeeNo} · ${p.employeeType}` }))}
          />
        </Form.Item>
        <Form.Item name="sign_task_id" label="法大大签署任务号（signTaskId）" rules={[{ required: true, message: '请输入法大大任务号' }]}>
          <Input placeholder="如 FDD-EXT-20261214-01" />
        </Form.Item>
        <Form.Item name="reason" label="认领归档原因" rules={[{ required: true, whitespace: true, message: '请填写认领原因' }]}>
          <Input.TextArea rows={2} placeholder="如 法大大后台直签特殊合同，补录归档至 MMOS 台账" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
