import React from 'react';
import {
  Alert, Badge, Button, Card, Descriptions, Divider, Drawer, Empty, Form, Input, InputNumber,
  Modal, Popconfirm, Segmented, Select, Space, Statistic, Steps, Switch, Table, Tag, Tooltip, Upload, message,
} from 'antd';
import {
  CheckCircleOutlined, CloseCircleOutlined, CopyOutlined, DownloadOutlined, EyeOutlined,
  ExperimentOutlined, FileAddOutlined, HistoryOutlined, LinkOutlined, PlusOutlined,
  SafetyCertificateOutlined, SyncOutlined, UploadOutlined,
} from '@ant-design/icons';
import {
  BATCH_ITEM_STATUS_LABELS, CONTRACT_VARIABLE_REGISTRY, DEFAULT_CROSS_PAGE_CONFIG, DEFAULT_SIGN_ANCHORS,
  ENTRY_SOURCE_LABELS, PAY_UNIT_LABELS, SAMPLE_DOCX_PRESETS, SCENE_LABELS, TEMPLATE_STATUS_LABELS,
  TRIGGER_MODE_LABELS, buildPersonRuleContext, createContractTemplate, generateSigningUrl, getBatchSummaryCounts,
  inspectTemplateContent, loadContractCenter, matchDispatchRule, parseDocxArrayBuffer, parseOfferCompensation,
  publishNewTemplateVersion, renderContractPreviewData, setSigningMode, setTemplateStatus,
  simulateBatchItemEvent, subscribeContractCenter, toggleDispatchRule, upsertDispatchRule,
  upsertSigningEntity, verifySigningEntity,
} from '../data/contractCenter';
import { CONTRACT_TYPES } from '../data/hrPersonnelContracts';
import { loadHr, subscribeHr } from '../data/hrWorkspace';
import ContractPreviewModal from './ContractPreviewModal';
import './contract-center.css';

export function useContractCenter() {
  const [state, setState] = React.useState(() => loadContractCenter());
  const refresh = React.useCallback(() => setState(loadContractCenter()), []);
  React.useEffect(() => subscribeContractCenter(refresh), [refresh]);
  return { state, refresh };
}

function useHrSnapshot() {
  const [hr, setHr] = React.useState(() => loadHr());
  React.useEffect(() => subscribeHr(() => setHr(loadHr())), []);
  return hr;
}

const STATUS_TAG_COLOR = {
  DRAFT: 'default',
  PUBLISHED: 'success',
  DISABLED: 'error',
};

const BATCH_ITEM_TAG_COLOR = {
  QUEUED: 'default',
  RENDERING: 'processing',
  SENT_TO_FADADA: 'blue',
  SIGNED: 'success',
  FAILED: 'error',
  NEEDS_REVIEW: 'warning',
  SKIPPED: 'default',
};

const EMPLOYMENT_TYPE_OPTIONS = ['全职', '在校实习生', '兼职', '劳务返聘', '毕业实习生'];

function VariableCheatSheet({ onCopy }) {
  const groups = React.useMemo(() => {
    const map = new Map();
    for (const item of CONTRACT_VARIABLE_REGISTRY) {
      if (!map.has(item.group)) map.set(item.group, []);
      map.get(item.group).push(item);
    }
    return [...map.entries()];
  }, []);

  const copyVar = async key => {
    const token = `{{${key}}}`;
    try {
      await navigator.clipboard?.writeText(token);
      message.success(`已复制占位符 ${token}`);
    } catch {
      message.info(`占位符：${token}`);
    }
    onCopy?.(token);
  };

  return (
    <div className="cc-var-sidebar">
      <h4>可用变量速查栏（点击复制）</h4>
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 10, fontSize: 12 }}
        title="严禁使用 {{签署日期}}"
        description="落款日期请留空并写明「甲方签署日期：」与「乙方签署日期：」，由法大大自动填充司法时间戳。"
      />
      {groups.map(([groupName, items]) => (
        <div key={groupName} className="cc-var-group">
          <div className="cc-var-group-title">{groupName}</div>
          <div className="cc-var-chips">
            {items.map(item => (
              <Tooltip key={item.key} title={`${item.description}（示例：${item.mockValue}）`}>
                <button type="button" className="cc-var-chip" onClick={() => copyVar(item.key)}>
                  {`{{${item.key}}}`}
                </button>
              </Tooltip>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ===========================================================================
// 1. 合同模板库（纯模板资产 + 3 步创建/新版抽屉 + 不可变版本历史）
// ===========================================================================

export function ContractTemplateLibraryTab({ role }) {
  const { state, refresh } = useContractCenter();
  const hr = ['人事', 'HR'].includes(role);
  const [keyword, setKeyword] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState();
  const [typeFilter, setTypeFilter] = React.useState();
  const [previewData, setPreviewData] = React.useState(null);
  const [historyTplId, setHistoryTplId] = React.useState('');

  // 3-step Wizard Drawer state (create new OR upload new version)
  const [wizardOpen, setWizardOpen] = React.useState(false);
  const [wizardTargetId, setWizardTargetId] = React.useState(''); // '' = create, tplId = new version
  const [wizardStep, setWizardStep] = React.useState(0);
  const [wizardForm, setWizardForm] = React.useState(null);
  const [inspection, setInspection] = React.useState(null);
  const [wizardError, setWizardError] = React.useState('');

  const openCreateWizard = () => {
    const preset = SAMPLE_DOCX_PRESETS[0];
    const init = {
      code: '',
      name: '',
      contract_type: '劳动合同',
      file_name: '',
      size_bytes: 0,
      uncompressed_bytes: 0,
      has_vba: false,
      valid_zip: true,
      has_document_xml: true,
      text_content: '',
      page_count: 1,
      anchor_multiplier: 1,
      enable_cross_page_seal: false,
      cross_page_seal_config: { ...DEFAULT_CROSS_PAGE_CONFIG },
      sign_anchors: JSON.parse(JSON.stringify(DEFAULT_SIGN_ANCHORS)),
      default_term_config: { contract_years: 3, probation_months: 3, start_date_source: 'hire_date' },
      allow_manual_select: true,
      field_mappings: [],
      change_note: '初始版本 v1',
      sampleHint: preset.id,
    };
    setWizardTargetId('');
    setWizardForm(init);
    setInspection(null);
    setWizardStep(0);
    setWizardError('');
    setWizardOpen(true);
  };

  const openNewVersionWizard = tpl => {
    const cur = tpl.versions.find(v => v.id === tpl.current_version_id) || tpl.versions.at(-1);
    const init = {
      code: tpl.code,
      name: tpl.name,
      contract_type: tpl.contract_type,
      file_name: cur?.file_name || `${tpl.code}.docx`,
      size_bytes: 120000,
      uncompressed_bytes: 240000,
      has_vba: false,
      valid_zip: true,
      has_document_xml: true,
      text_content: cur?.text_content || '',
      page_count: cur?.page_count || 2,
      anchor_multiplier: 1,
      enable_cross_page_seal: tpl.enable_cross_page_seal,
      cross_page_seal_config: { ...(tpl.cross_page_seal_config || DEFAULT_CROSS_PAGE_CONFIG) },
      sign_anchors: JSON.parse(JSON.stringify(tpl.sign_anchors || DEFAULT_SIGN_ANCHORS)),
      default_term_config: { ...(tpl.default_term_config || { contract_years: 3, probation_months: 3 }) },
      allow_manual_select: tpl.allow_manual_select,
      field_mappings: JSON.parse(JSON.stringify(cur?.field_mappings || [])),
      change_note: `v${(tpl.versions.length || 1) + 1} 条款修订`,
    };
    const res = inspectTemplateContent({
      fileName: init.file_name,
      sizeBytes: init.size_bytes,
      textContent: init.text_content,
      signAnchors: init.sign_anchors,
      manualVariables: init.field_mappings.filter(m => m.source === 'manual').map(m => m.var),
      pageCount: init.page_count,
    });
    setWizardTargetId(tpl.id);
    setWizardForm(init);
    setInspection(res);
    setWizardStep(0);
    setWizardError('');
    setWizardOpen(true);
  };

  const runInspection = (draft, manualVarsOverride) => {
    const manualVars = manualVarsOverride ?? (draft.field_mappings || []).filter(m => m.source === 'manual').map(m => m.var);
    const res = inspectTemplateContent({
      fileName: draft.file_name,
      sizeBytes: draft.size_bytes,
      uncompressedBytes: draft.uncompressed_bytes,
      hasVba: draft.has_vba,
      validZip: draft.valid_zip,
      hasDocumentXml: draft.has_document_xml,
      textContent: draft.text_content,
      signAnchors: draft.sign_anchors,
      manualVariables: manualVars,
      pageCount: draft.page_count,
      anchorMultiplier: draft.anchor_multiplier || 1,
    });
    setInspection(res);
    setWizardForm(prev => {
      if (!prev) return prev;
      const existingByVar = Object.fromEntries((prev.field_mappings || []).map(m => [m.var, m]));
      const mergedMappings = res.fieldMappings.map(m => existingByVar[m.var] ? { ...m, ...existingByVar[m.var] } : m);
      return { ...prev, ...draft, field_mappings: mergedMappings };
    });
    return res;
  };

  const handleRealFileUpload = async file => {
    try {
      const buf = await file.arrayBuffer();
      const parsed = await parseDocxArrayBuffer(buf, file.name);
      const nextDraft = {
        ...wizardForm,
        file_name: parsed.fileName,
        size_bytes: parsed.sizeBytes,
        uncompressed_bytes: parsed.uncompressedBytes || parsed.sizeBytes * 2,
        has_vba: parsed.hasVba,
        valid_zip: parsed.validZip,
        has_document_xml: parsed.hasDocumentXml,
        text_content: parsed.textContent,
        page_count: parsed.pageCount,
        anchor_multiplier: 1,
      };
      runInspection(nextDraft);
      message.info(`已完成文件「${file.name}」自动安全体检`);
    } catch (err) {
      message.error(`解析文件失败：${err.message}`);
    }
    return false;
  };

  const applySamplePreset = presetId => {
    const preset = SAMPLE_DOCX_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    const nextDraft = {
      ...wizardForm,
      file_name: preset.fileName,
      size_bytes: preset.sizeBytes,
      uncompressed_bytes: preset.sizeBytes * 2,
      has_vba: preset.hasVba,
      valid_zip: true,
      has_document_xml: !preset.hasVba,
      text_content: preset.textContent,
      page_count: preset.pageCount,
      anchor_multiplier: preset.anchorMultiplier || 1,
      code: wizardForm.code || (preset.id === 'sample-1page-supplement' ? 'supp_1p_demo' : 'labor_demo_2026'),
      name: wizardForm.name || preset.fileName.replace(/\.docx$/i, ''),
    };
    runInspection(nextDraft);
  };

  const saveWizard = publish => {
    setWizardError('');
    try {
      if (wizardTargetId) {
        publishNewTemplateVersion(wizardTargetId, {
          ...wizardForm,
          inspection,
          publish_immediately: publish,
        });
        message.success(publish ? '已发布新不可变模板版本，旧版本在途合同保持锁定原版本' : '已保存为新草稿版本');
      } else {
        createContractTemplate({
          ...wizardForm,
          inspection,
          publish,
        });
        message.success(publish ? '合同模板已创建完成并发布可用' : '合同模板已保存为草稿');
      }
      setWizardOpen(false);
      refresh();
    } catch (err) {
      setWizardError(err.message);
    }
  };

  const openTemplatePreview = (tpl, versionOverride = null) => {
    const ver = versionOverride || tpl.versions.find(v => v.id === tpl.current_version_id) || tpl.versions.at(-1);
    const defaultEntity = state.entities.find(e => e.is_enabled && e.silent_sign_enabled) || state.entities[0];
    setPreviewData(renderContractPreviewData({ template: tpl, version: ver, entity: defaultEntity }));
  };

  const downloadDraft = (tpl, ver) => {
    const blob = new Blob([ver.text_content || ''], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tpl.code}_v${ver.version_no}_${ver.file_name || 'template'}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message.success(`已下载 ${tpl.code} v${ver.version_no} 底稿文本（本地预览模式）`);
  };

  const rows = state.templates.filter(tpl =>
    (!statusFilter || tpl.status === statusFilter)
    && (!typeFilter || tpl.contract_type === typeFilter)
    && (!keyword || `${tpl.code} ${tpl.name} ${tpl.contract_type}`.toLowerCase().includes(keyword.trim().toLowerCase())),
  );

  const historyTpl = state.templates.find(t => t.id === historyTplId);

  const columns = [
    {
      title: '模板名称 / 编码',
      key: 'name',
      width: 270,
      render: (_, tpl) => (
        <div>
          <strong>{tpl.name}</strong>
          <div className="hr-cell-note"><code>{tpl.code}</code></div>
        </div>
      ),
    },
    { title: '归档合同类型', dataIndex: 'contract_type', width: 130, render: v => <Tag>{v}</Tag> },
    {
      title: '当前生效版本',
      key: 'version',
      width: 120,
      render: (_, tpl) => {
        const cur = tpl.versions.find(v => v.id === tpl.current_version_id) || tpl.versions.at(-1);
        return (
          <Space direction="vertical" size={0}>
            <Tag color="blue">v{cur?.version_no || 1}</Tag>
            <span className="hr-cell-note">{cur?.page_count || 1} 页 · {cur?.declared_variables?.length || 0} 变量</span>
          </Space>
        );
      },
    },
    {
      title: '企业骑缝章',
      key: 'cross',
      width: 135,
      render: (_, tpl) => {
        const cur = tpl.versions.find(v => v.id === tpl.current_version_id) || tpl.versions.at(-1);
        const pages = cur?.page_count || 1;
        return tpl.enable_cross_page_seal
          ? <Tag color={pages < 2 ? 'orange' : 'red'}>{pages < 2 ? '开（单页自动跳过）' : '开启'}</Tag>
          : <Tag>关闭</Tag>;
      },
    },
    {
      title: '绑定规则数',
      key: 'rules',
      width: 110,
      render: (_, tpl) => {
        const total = state.rules.filter(r => r.template_id === tpl.id).length;
        const enabled = state.rules.filter(r => r.template_id === tpl.id && r.is_enabled).length;
        return <span>{enabled} 启用 / {total} 共计</span>;
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 115,
      render: s => <Tag color={STATUS_TAG_COLOR[s]}>{TEMPLATE_STATUS_LABELS[s] || s}</Tag>,
    },
    {
      title: '默认期限',
      key: 'term',
      width: 135,
      render: (_, tpl) => {
        const cfg = tpl.default_term_config || {};
        return <span>{cfg.contract_years ?? 3}年 / 试用{cfg.probation_months ?? 0}月</span>;
      },
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 260,
      render: (_, tpl) => (
        <Space size={4} wrap>
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => openTemplatePreview(tpl)}>预览PDF</Button>
          <Button type="link" size="small" icon={<HistoryOutlined />} onClick={() => setHistoryTplId(tpl.id)}>版本({tpl.versions.length})</Button>
          {hr && <Button type="link" size="small" onClick={() => openNewVersionWizard(tpl)}>上传新版</Button>}
          {hr && tpl.status !== 'PUBLISHED' && (
            <Button
              type="link"
              size="small"
              onClick={() => {
                try { setTemplateStatus(tpl.id, 'PUBLISHED'); message.success('模板已发布为可用状态'); }
                catch (e) { message.error(e.message); }
              }}
            >发布</Button>
          )}
          {hr && tpl.status === 'PUBLISHED' && (
            <Popconfirm
              title="确认停用该模板？"
              description="若仍被启用中的发送规则引用将自动拦截。"
              onConfirm={() => {
                try { setTemplateStatus(tpl.id, 'DISABLED'); message.success('模板已停用'); }
                catch (e) { message.error(e.message); }
              }}
            >
              <Button type="link" danger size="small">停用</Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const wizardPreview = React.useMemo(() => {
    if (!wizardForm) return null;
    const fakeTpl = { name: wizardForm.name || '未命名模板', code: wizardForm.code || 'draft', contract_type: wizardForm.contract_type, enable_cross_page_seal: wizardForm.enable_cross_page_seal };
    const fakeVer = {
      version_no: wizardTargetId ? ((state.templates.find(t => t.id === wizardTargetId)?.versions.length || 1) + 1) : 1,
      file_name: wizardForm.file_name,
      text_content: wizardForm.text_content,
      page_count: wizardForm.page_count,
      declared_variables: inspection?.declaredVariables || [],
      detected_anchors: inspection?.detectedAnchors || {},
      enable_cross_page_seal_snapshot: wizardForm.enable_cross_page_seal,
      cross_page_seal_config_snapshot: wizardForm.cross_page_seal_config,
    };
    return renderContractPreviewData({ template: fakeTpl, version: fakeVer, entity: state.entities.find(e => e.is_enabled && e.silent_sign_enabled) });
  }, [wizardForm, wizardTargetId, inspection, state.templates, state.entities]);

  return (
    <div className="cc-section">
      <div className="cc-mode-bar">
        <Space wrap>
          <Tag color="blue">双层解耦架构</Tag>
          <span><strong>纯模板资产库</strong>（不含公司/部门/岗位路由条件；发布新版生成不可变版本 vN+1，不改动已发合同）</span>
        </Space>
        <Space wrap>
          <span className="hr-muted">灰度切换开关 <code>CONTRACT_SIGNING_MODE</code>：</span>
          <Segmented
            size="small"
            disabled={!hr}
            value={state.signing_mode}
            onChange={v => { setSigningMode(v); message.success(`灰度模式已切换为 ${v}`); }}
            options={[
              { value: 'hybrid', label: 'hybrid（灰度默认）' },
              { value: 'word_pdf', label: 'word_pdf（全面新引擎）' },
              { value: 'legacy_template', label: 'legacy_template（10秒回滚）' },
            ]}
          />
        </Space>
      </div>

      <Card className="hr-table-card">
        <div className="cc-toolbar">
          <div className="cc-filters">
            <Input.Search allowClear placeholder="搜索模板编码 / 名称" style={{ width: 240 }} value={keyword} onChange={e => setKeyword(e.target.value)} />
            <Select allowClear placeholder="全部合同类型" style={{ width: 150 }} value={typeFilter} onChange={setTypeFilter} options={CONTRACT_TYPES.map(v => ({ value: v, label: v }))} />
            <Select allowClear placeholder="全部状态" style={{ width: 140 }} value={statusFilter} onChange={setStatusFilter} options={Object.entries(TEMPLATE_STATUS_LABELS).map(([value, label]) => ({ value, label }))} />
          </div>
          {hr && <Button type="primary" icon={<FileAddOutlined />} onClick={openCreateWizard}>新建合同模板</Button>}
        </div>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={rows}
          scroll={{ x: 1200 }}
          pagination={{ pageSize: 8, showTotal: total => `共 ${total} 份合同模板` }}
          locale={{ emptyText: <Empty description="暂无合同模板" /> }}
        />
      </Card>

      {/* 3-Step Create / Upload New Version Drawer */}
      <Drawer
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        size={1120}
        destroyOnHidden
        title={wizardTargetId ? `上传新不可变版本 · ${wizardForm?.name}（将生成 v${(state.templates.find(t => t.id === wizardTargetId)?.versions.length || 1) + 1}）` : '新建合同模板（3 步引导）'}
        extra={
          <Space>
            {wizardStep > 0 && <Button onClick={() => setWizardStep(s => s - 1)}>上一步</Button>}
            {wizardStep < 2 && (
              <Button
                type="primary"
                onClick={() => {
                  if (wizardStep === 0 && !wizardForm?.file_name) {
                    message.warning('请先上传 .docx 文件或选择一个内置测试样例');
                    return;
                  }
                  setWizardStep(s => s + 1);
                }}
              >下一步</Button>
            )}
            {wizardStep === 2 && (
              <>
                <Button onClick={() => saveWizard(false)}>保存为草稿</Button>
                <Button type="primary" disabled={!inspection?.passed} onClick={() => saveWizard(true)}>创建完成并发布</Button>
              </>
            )}
          </Space>
        }
      >
        {wizardForm && (
          <>
            <Steps
              current={wizardStep}
              style={{ marginBottom: 20 }}
              items={[
                { title: '① 上传 Word 与安全体检', description: '5步校验 · 变量提取 · 锚点扫描' },
                { title: '② 映射、期限与骑缝章配置', description: '空值展示 · 合同年限 · 骑缝章开关' },
                { title: '③ 模拟预览 PDF 确认发布', description: 'Mock 填词试渲染与签章预览' },
              ]}
            />
            {wizardError && <Alert type="error" showIcon title={wizardError} style={{ marginBottom: 14 }} />}

            {wizardStep === 0 && (
              <div className="cc-two-col">
                <div>
                  <Card size="small" title="基础元数据（纯模板属性，不耦合发送条件）" style={{ marginBottom: 14 }}>
                    <div className="hr-form-columns">
                      <div>
                        <label style={{ display: 'block', marginBottom: 4, fontWeight: 500 }}>模板编码 *</label>
                        <Input
                          disabled={!!wizardTargetId}
                          placeholder="如 labor_ft_2026（字母/数字/_/-）"
                          value={wizardForm.code}
                          onChange={e => setWizardForm({ ...wizardForm, code: e.target.value })}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', marginBottom: 4, fontWeight: 500 }}>模板展示名 *</label>
                        <Input
                          placeholder="如 重庆沐晨-全职劳动合同（含8附件）"
                          value={wizardForm.name}
                          onChange={e => setWizardForm({ ...wizardForm, name: e.target.value })}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', marginBottom: 4, fontWeight: 500 }}>归档合同类型 *</label>
                        <Select
                          style={{ width: '100%' }}
                          value={wizardForm.contract_type}
                          onChange={v => setWizardForm({ ...wizardForm, contract_type: v })}
                          options={CONTRACT_TYPES.map(v => ({ value: v, label: v }))}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', marginBottom: 4, fontWeight: 500 }}>本次修订说明</label>
                        <Input value={wizardForm.change_note} onChange={e => setWizardForm({ ...wizardForm, change_note: e.target.value })} />
                      </div>
                    </div>
                  </Card>

                  <Card size="small" title="上传 Word 底稿（.docx ≤ 10MB）或选用测试样例" style={{ marginBottom: 14 }}>
                    <Space wrap style={{ marginBottom: 12 }}>
                      <Upload beforeUpload={handleRealFileUpload} accept=".docx,.docm" showUploadList={false}>
                        <Button icon={<UploadOutlined />} type="primary" ghost>上传本地 .docx 文件</Button>
                      </Upload>
                      <Select
                        placeholder="或一键载入验收样例（含 TC-01 / TC-07）"
                        style={{ width: 340 }}
                        onChange={applySamplePreset}
                        options={SAMPLE_DOCX_PRESETS.map(p => ({ value: p.id, label: p.label }))}
                      />
                    </Space>
                    {wizardForm.file_name && (
                      <div style={{ marginBottom: 10 }}>
                        <Tag color="blue">{wizardForm.file_name}</Tag>
                        <Tag>{(wizardForm.size_bytes / 1024).toFixed(1)} KB</Tag>
                        <Tag>预计 {wizardForm.page_count} 页</Tag>
                      </div>
                    )}
                    <label style={{ display: 'block', marginBottom: 4, fontSize: 12, color: '#64748b' }}>
                      文档正文预览（支持直接修改以即时验证白名单/SSTI/锚点体检拦截）：
                    </label>
                    <Input.TextArea
                      rows={6}
                      value={wizardForm.text_content}
                      onChange={e => {
                        const next = { ...wizardForm, text_content: e.target.value };
                        setWizardForm(next);
                        if (next.file_name) runInspection(next);
                      }}
                    />
                  </Card>

                  <Card
                    size="small"
                    title={
                      <Space>
                        <span>自动安全与合规体检结果</span>
                        {inspection && (
                          inspection.passed
                            ? <Tag color="success" icon={<CheckCircleOutlined />}>全部通过，可发布</Tag>
                            : <Tag color="error" icon={<CloseCircleOutlined />}>存在阻断项，禁止发布</Tag>
                        )}
                      </Space>
                    }
                  >
                    {!inspection ? (
                      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="上传 .docx 或载入样例后立即执行 4 步体检" />
                    ) : (
                      <>
                        {inspection.steps.map(step => (
                          <div key={step.key} className={`cc-inspect-step ${step.passed ? 'is-pass' : 'is-fail'}`}>
                            <div className="cc-inspect-title">
                              {step.passed ? <CheckCircleOutlined style={{ color: '#16a34a', marginRight: 6 }} /> : <CloseCircleOutlined style={{ color: '#dc2626', marginRight: 6 }} />}
                              {step.title}
                            </div>
                            {step.messages.map((msg, i) => <div key={i} className="cc-inspect-msg">{msg}</div>)}
                          </div>
                        ))}
                        {inspection.warnings.map((w, i) => <Alert key={i} type="warning" showIcon title={w} style={{ marginTop: 8 }} />)}
                      </>
                    )}
                  </Card>
                </div>

                <VariableCheatSheet />
              </div>
            )}

            {wizardStep === 1 && (
              <Space direction="vertical" style={{ width: '100%' }} size={16}>
                <Card size="small" title="默认合同期限、试用期与骑缝章配置">
                  <div className="hr-form-columns">
                    <div>
                      <label style={{ display: 'block', marginBottom: 4 }}>默认合同年限（年）</label>
                      <InputNumber
                        min={0.5}
                        max={20}
                        step={0.5}
                        style={{ width: '100%' }}
                        value={wizardForm.default_term_config.contract_years}
                        onChange={v => setWizardForm({ ...wizardForm, default_term_config: { ...wizardForm.default_term_config, contract_years: v ?? 3 } })}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: 4 }}>默认试用期月数（0 代表无试用期）</label>
                      <InputNumber
                        min={0}
                        max={6}
                        style={{ width: '100%' }}
                        value={wizardForm.default_term_config.probation_months}
                        onChange={v => setWizardForm({ ...wizardForm, default_term_config: { ...wizardForm.default_term_config, probation_months: v ?? 0 } })}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: 4 }}>允许 3 个批量发单入口手动选用</label>
                      <Switch
                        checked={wizardForm.allow_manual_select}
                        checkedChildren="允许"
                        unCheckedChildren="仅规则"
                        onChange={v => setWizardForm({ ...wizardForm, allow_manual_select: v })}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: 4 }}><strong>企业骑缝章（enable_cross_page_seal）</strong></label>
                      <Space>
                        <Switch
                          checked={wizardForm.enable_cross_page_seal}
                          checkedChildren="开启骑缝章"
                          unCheckedChildren="关闭"
                          onChange={v => setWizardForm({ ...wizardForm, enable_cross_page_seal: v })}
                        />
                        {wizardForm.enable_cross_page_seal && wizardForm.page_count < 2 && (
                          <Tag color="orange">当前为单页 PDF，发射时将自动跳过</Tag>
                        )}
                      </Space>
                    </div>
                  </div>
                  {wizardForm.enable_cross_page_seal && (
                    <div style={{ marginTop: 12 }}>
                      <Space wrap>
                        <span>骑缝章纵向位置比例（position_y_ratio，默认 0.5 居中）：</span>
                        <InputNumber
                          min={0.2}
                          max={0.8}
                          step={0.05}
                          value={wizardForm.cross_page_seal_config.position_y_ratio}
                          onChange={v => setWizardForm({ ...wizardForm, cross_page_seal_config: { ...wizardForm.cross_page_seal_config, position_y_ratio: v ?? 0.5 } })}
                        />
                        <span className="hr-muted">X 坐标按 PDF 页宽右侧边缘自动计算</span>
                      </Space>
                    </div>
                  )}
                </Card>

                <Card size="small" title="4 类签章与自动签署日期关键字锚点（法大大 /file/get-keyword-positions）">
                  <Table
                    size="small"
                    pagination={false}
                    rowKey="key"
                    dataSource={Object.entries(wizardForm.sign_anchors).map(([k, cfg]) => ({ key: k, ...cfg, hits: inspection?.detectedAnchors?.[k] ?? 0 }))}
                    columns={[
                      { title: '控件用途', dataIndex: 'label', width: 130 },
                      { title: '法大大控件类型', dataIndex: 'fieldType', width: 130, render: v => <code>{v}</code> },
                      { title: '签署顺序', dataIndex: 'orderNo', width: 130, render: v => v === 1 ? <Tag color="blue">orderNo=1 员工先签</Tag> : <Tag color="red">orderNo=2 企业静默签</Tag> },
                      {
                        title: '定位关键字',
                        dataIndex: 'keyword',
                        width: 190,
                        render: (v, row) => (
                          <Input
                            size="small"
                            value={v}
                            onChange={e => {
                              const nextAnchors = { ...wizardForm.sign_anchors, [row.key]: { ...wizardForm.sign_anchors[row.key], keyword: e.target.value } };
                              runInspection({ ...wizardForm, sign_anchors: nextAnchors });
                            }}
                          />
                        ),
                      },
                      { title: '偏移 (X, Y)', render: (_, row) => `(+${row.offset_x}, ${row.offset_y})`, width: 100 },
                      { title: '文档命中次数', dataIndex: 'hits', width: 110, render: v => <Tag color={v > 0 ? 'success' : 'error'}>{v} 处</Tag> },
                    ]}
                  />
                </Card>

                <Card size="small" title={`占位符字段映射（共提取 ${wizardForm.field_mappings.length} 个）`}>
                  <Table
                    size="small"
                    pagination={{ pageSize: 8 }}
                    rowKey="var"
                    dataSource={wizardForm.field_mappings}
                    columns={[
                      { title: '占位符', dataIndex: 'var', render: v => <code>{`{{${v}}}`}</code>, width: 160 },
                      {
                        title: '取值来源',
                        dataIndex: 'source',
                        width: 140,
                        render: (v, row, idx) => (
                          <Select
                            size="small"
                            style={{ width: 120 }}
                            value={v}
                            onChange={nextVal => {
                              const nextMappings = wizardForm.field_mappings.map((m, i) => i === idx ? { ...m, source: nextVal } : m);
                              runInspection({ ...wizardForm, field_mappings: nextMappings }, nextMappings.filter(m => m.source === 'manual').map(m => m.var));
                            }}
                            options={[
                              { value: 'system', label: 'system 系统' },
                              { value: 'computed', label: 'computed 计算' },
                              { value: 'manual', label: 'manual 发前手填' },
                            ]}
                          />
                        ),
                      },
                      {
                        title: '必填',
                        dataIndex: 'required',
                        width: 80,
                        render: (v, _, idx) => (
                          <Switch
                            size="small"
                            checked={v}
                            onChange={checked => {
                              const nextMappings = wizardForm.field_mappings.map((m, i) => i === idx ? { ...m, required: checked } : m);
                              setWizardForm({ ...wizardForm, field_mappings: nextMappings });
                            }}
                          />
                        ),
                      },
                      {
                        title: '空值 / "/" 展示',
                        dataIndex: 'empty_display',
                        width: 140,
                        render: (v, _, idx) => (
                          <Select
                            size="small"
                            style={{ width: 110 }}
                            value={v || '0'}
                            onChange={val => {
                              const nextMappings = wizardForm.field_mappings.map((m, i) => i === idx ? { ...m, empty_display: val } : m);
                              setWizardForm({ ...wizardForm, field_mappings: nextMappings });
                            }}
                            options={[{ value: '0', label: '输出 0' }, { value: '/', label: '输出 /' }, { value: '', label: '留空' }]}
                          />
                        ),
                      },
                      { title: '格式说明', dataIndex: 'format' },
                    ]}
                  />
                </Card>
              </Space>
            )}

            {wizardStep === 2 && wizardPreview && (
              <Space direction="vertical" style={{ width: '100%' }} size={12}>
                {!inspection?.passed && (
                  <Alert
                    type="error"
                    showIcon
                    title="体检未通过，无法直接发布"
                    description={inspection?.errors?.join('；')}
                  />
                )}
                <Alert
                  type="info"
                  showIcon
                  title="步骤 ③ 模拟预览确认"
                  description="以下使用全量 Mock 数据模拟 docxtpl 填词 + LibreOffice 转文字版 PDF 效果。确认无误后点击右上角「创建完成并发布」。"
                />
                <Descriptions size="small" bordered column={2} items={[
                  { key: 'code', label: '模板编码', children: wizardForm.code || '（待填）' },
                  { key: 'name', label: '模板名称', children: wizardForm.name || '（待填）' },
                  { key: 'cross', label: '企业骑缝章', children: wizardPreview.crossSkipNote },
                  { key: 'order', label: '签署模式', children: wizardPreview.signingOrderText },
                ]} />
                <div className="cc-pdf-sheet">
                  {wizardPreview.crossApplied && <div className="cc-pdf-cross-seal">企业骑缝章</div>}
                  <div className="cc-pdf-sheet-title">{wizardPreview.title}</div>
                  <div className="cc-pdf-body">{wizardPreview.renderedText}</div>
                </div>
              </Space>
            )}
          </>
        )}
      </Drawer>

      {/* Immutable Version History Drawer */}
      <Drawer
        open={!!historyTpl}
        onClose={() => setHistoryTplId('')}
        size={880}
        destroyOnHidden
        title={historyTpl ? `不可变版本历史 · ${historyTpl.name} (${historyTpl.code})` : ''}
      >
        {historyTpl && (
          <>
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 14 }}
              title="不可变版本设计红线"
              description="每次修订 Word 底稿、变量映射或骑缝章配置并发布都会生成自增新版本，历史版本及 TOS 底稿永久只读不可覆盖；已发在途与已签合同继续锁定其发单时版本。"
            />
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={[...historyTpl.versions].reverse()}
              columns={[
                {
                  title: '版本',
                  dataIndex: 'version_no',
                  width: 110,
                  render: (v, row) => (
                    <Space>
                      <Tag color={row.id === historyTpl.current_version_id ? 'blue' : 'default'}>v{v}</Tag>
                      {row.id === historyTpl.current_version_id && <Tag color="success">当前生效</Tag>}
                    </Space>
                  ),
                },
                { title: 'Word 文件 / SHA-256', render: (_, row) => <><div>{row.file_name}</div><span className="hr-cell-note"><code>{row.file_sha256?.slice(0, 16)}…</code> · {row.page_count} 页</span></> },
                { title: '骑缝章快照', dataIndex: 'enable_cross_page_seal_snapshot', width: 100, render: v => v ? <Tag color="red">开</Tag> : <Tag>关</Tag> },
                { title: '变更说明', dataIndex: 'change_note' },
                { title: '发布人 / 时间', render: (_, row) => <>{row.created_by}<div className="hr-cell-note">{String(row.created_at || '').slice(0, 16).replace('T', ' ')}</div></>, width: 160 },
                {
                  title: '操作',
                  width: 140,
                  render: (_, row) => (
                    <Space size={4}>
                      <Button type="link" size="small" onClick={() => openTemplatePreview(historyTpl, row)}>预览PDF</Button>
                      <Button type="link" size="small" icon={<DownloadOutlined />} onClick={() => downloadDraft(historyTpl, row)}>底稿</Button>
                    </Space>
                  ),
                },
              ]}
            />
          </>
        )}
      </Drawer>

      <ContractPreviewModal open={!!previewData} preview={previewData} onClose={() => setPreviewData(null)} />
    </div>
  );
}

// ===========================================================================
// 2. 合同发送规则（多维条件路由 + 409 冲突拦截 + 模拟匹配测试 + Offer 薪酬预览）
// ===========================================================================

export function ContractDispatchRulesTab({ role }) {
  const { state, refresh } = useContractCenter();
  const hrState = useHrSnapshot();
  const hr = ['人事', 'HR'].includes(role);

  const [sceneTab, setSceneTab] = React.useState('ALL');
  const [enabledFilter, setEnabledFilter] = React.useState();
  const [templateFilter, setTemplateFilter] = React.useState();

  const [editDrawer, setEditDrawer] = React.useState(null); // null | { rule }
  const [ruleError, setRuleError] = React.useState('');
  const [form] = Form.useForm();

  const [simOpen, setSimOpen] = React.useState(false);
  const [simMode, setSimMode] = React.useState('person');
  const [simScene, setSimScene] = React.useState('ONBOARDING');
  const [simPersonId, setSimPersonId] = React.useState('hr-3');
  const [simManual, setSimManual] = React.useState({
    company_id: 'comp-cq-muchen',
    employment_type: '全职',
    department_id: 'dept-9-5',
    position_name: '数据标注员',
    pay_unit: 'MONTHLY',
    base_salary: 8500,
  });
  const [simResult, setSimResult] = React.useState(null);
  const [offerModalOpen, setOfferModalOpen] = React.useState(false);

  const publishedTemplates = state.templates.filter(t => t.status === 'PUBLISHED');

  const openRuleEdit = rule => {
    setRuleError('');
    setEditDrawer(rule ? { rule } : { rule: null });
    form.resetFields();
    if (rule) {
      form.setFieldsValue({
        ...rule,
        position_keywords_text: (rule.position_keywords || []).join('，'),
      });
    } else {
      form.setFieldsValue({
        scene: sceneTab === 'RENEWAL' ? 'RENEWAL' : 'ONBOARDING',
        trigger_mode: 'MANUAL_CONFIRM',
        priority: 30,
        is_enabled: true,
        company_ids: [],
        employment_types: [],
        department_ids: [],
        position_ids: [],
        pay_unit: '',
      });
    }
  };

  const saveRule = async () => {
    setRuleError('');
    try {
      const vals = await form.validateFields();
      const keywords = String(vals.position_keywords_text || '')
        .split(/[,，、;；\s]+/)
        .map(s => s.trim())
        .filter(Boolean);
      upsertDispatchRule({
        ...vals,
        id: editDrawer?.rule?.id,
        position_keywords: keywords,
      });
      message.success('合同发送规则已保存');
      setEditDrawer(null);
      refresh();
    } catch (err) {
      if (err?.message) setRuleError(err.message);
    }
  };

  const runSimulation = () => {
    let ctx;
    if (simMode === 'person') {
      const person = hrState.people.find(p => p.id === simPersonId);
      if (!person) return message.warning('请选择测试员工');
      ctx = buildPersonRuleContext(person, hrState, state);
    } else {
      const entity = state.entities.find(e => e.company_id === simManual.company_id);
      const dept = hrState.departments.find(d => d.id === simManual.department_id);
      ctx = {
        ...simManual,
        company_name: entity?.company_name || simManual.company_id,
        department_name: dept?.name || simManual.department_id,
      };
    }
    const res = matchDispatchRule(state, simScene, ctx, hrState.departments);
    setSimResult({ ctx, res });
  };

  const rows = [...state.rules]
    .filter(r =>
      (sceneTab === 'ALL' || r.scene === sceneTab)
      && (enabledFilter === undefined || r.is_enabled === enabledFilter)
      && (!templateFilter || r.template_id === templateFilter),
    )
    .sort((a, b) => (a.priority - b.priority) || a.id.localeCompare(b.id));

  const renderConditionTags = r => {
    const tags = [];
    if (r.company_ids?.length) {
      const names = r.company_ids.map(id => state.entities.find(e => e.company_id === id)?.company_name || id);
      tags.push(<Tag key="comp" color="geekblue">主体：{names.join(' / ')}</Tag>);
    }
    if (r.employment_types?.length) tags.push(<Tag key="emp" color="cyan">用工：{r.employment_types.join(' / ')}</Tag>);
    if (r.department_ids?.length) {
      const names = r.department_ids.map(id => hrState.departments.find(d => d.id === id)?.name || id);
      tags.push(<Tag key="dept" color="purple">部门(含子部门)：{names.join(' / ')}</Tag>);
    }
    if (r.position_ids?.length) {
      const names = r.position_ids.map(id => hrState.positions.find(p => p.id === id)?.name || id);
      tags.push(<Tag key="pos">岗位：{names.join(' / ')}</Tag>);
    }
    if (r.position_keywords?.length) tags.push(<Tag key="kw">岗位关键词：{r.position_keywords.join(' / ')}</Tag>);
    if (r.pay_unit) tags.push(<Tag key="pay" color="gold">计薪：{PAY_UNIT_LABELS[r.pay_unit]}</Tag>);
    if (r.salary_min != null || r.salary_max != null) {
      tags.push(<Tag key="sal" color="orange">基数薪资：[{r.salary_min ?? 0}, {r.salary_max ?? '∞'}]</Tag>);
    }
    if (!tags.length) tags.push(<Tag key="any">不限条件（兜底规则）</Tag>);
    return <Space size={[4, 4]} wrap>{tags}</Space>;
  };

  const columns = [
    { title: '优先级', dataIndex: 'priority', width: 85, render: v => <Tag color="blue">P{v}</Tag> },
    {
      title: '规则名称',
      dataIndex: 'name',
      width: 220,
      render: (v, r) => (
        <div>
          <strong>{v}</strong>
          <div className="hr-cell-note">{SCENE_LABELS[r.scene] || r.scene}</div>
        </div>
      ),
    },
    { title: '路由匹配条件（AND 组合，空为不限）', key: 'cond', width: 340, render: (_, r) => renderConditionTags(r) },
    {
      title: '绑定模板',
      key: 'tpl',
      width: 220,
      render: (_, r) => {
        const tpl = state.templates.find(t => t.id === r.template_id);
        const cur = tpl?.versions?.find(v => v.id === tpl.current_version_id);
        return tpl ? (
          <div>
            <span>{tpl.name}</span>
            <div className="hr-cell-note">v{cur?.version_no || 1} · {TEMPLATE_STATUS_LABELS[tpl.status]}</div>
          </div>
        ) : <Tag color="error">模板缺失</Tag>;
      },
    },
    {
      title: '触发模式（C1）',
      dataIndex: 'trigger_mode',
      width: 155,
      render: v => <Tag color={v === 'AUTO_DISPATCH' ? 'green' : 'gold'}>{TRIGGER_MODE_LABELS[v] || v}</Tag>,
    },
    {
      title: '启停状态',
      dataIndex: 'is_enabled',
      width: 100,
      render: (enabled, r) => (
        <Switch
          disabled={!hr}
          checked={enabled}
          checkedChildren="启用"
          unCheckedChildren="停用"
          onChange={() => {
            try { toggleDispatchRule(r.id); message.success(enabled ? '规则已停用' : '规则已启用'); }
            catch (e) { message.error(e.message); }
          }}
        />
      ),
    },
    {
      title: '操作',
      fixed: 'right',
      width: 90,
      render: (_, r) => hr ? <Button type="link" size="small" onClick={() => openRuleEdit(r)}>编辑</Button> : '只读',
    },
  ];

  const offerRows = (state.offerSnapshots || []).map(item => ({ ...item, parsed: parseOfferCompensation(item) }));

  return (
    <div className="cc-section">
      <Card className="hr-table-card">
        <div className="cc-toolbar">
          <div className="cc-filters">
            <Segmented
              value={sceneTab}
              onChange={setSceneTab}
              options={[
                { value: 'ALL', label: `全部规则 (${state.rules.length})` },
                { value: 'ONBOARDING', label: `入职场景 (${state.rules.filter(r => r.scene === 'ONBOARDING').length})` },
                { value: 'RENEWAL', label: `续签场景 (${state.rules.filter(r => r.scene === 'RENEWAL').length})` },
              ]}
            />
            <Select
              allowClear
              placeholder="筛选启停"
              style={{ width: 120 }}
              value={enabledFilter}
              onChange={setEnabledFilter}
              options={[{ value: true, label: '已启用' }, { value: false, label: '已停用' }]}
            />
            <Select
              allowClear
              placeholder="筛选绑定模板"
              style={{ width: 210 }}
              value={templateFilter}
              onChange={setTemplateFilter}
              options={state.templates.map(t => ({ value: t.id, label: t.name }))}
            />
          </div>
          <Space wrap>
            <Button onClick={() => setOfferModalOpen(true)}>飞书 Offer 薪酬清洗核对</Button>
            <Button icon={<ExperimentOutlined />} onClick={() => { setSimResult(null); setSimOpen(true); }}>规则模拟测试</Button>
            {hr && <Button type="primary" icon={<PlusOutlined />} onClick={() => openRuleEdit(null)}>新建发送规则</Button>}
          </Space>
        </div>

        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          title="优先级裁决与防冲突红线"
          description="优先级数字越小越先命中；同场景 + 同条件 + 同优先级禁止同时启用（409 拦截）；0 条命中时返回 UNMATCHED，绝不静默回退乱发模板。"
        />

        <Table
          rowKey="id"
          columns={columns}
          dataSource={rows}
          scroll={{ x: 1200 }}
          pagination={{ pageSize: 10 }}
          locale={{ emptyText: <Empty description="暂无发送规则" /> }}
        />
      </Card>

      {/* Edit / Create Rule Drawer */}
      <Drawer
        open={!!editDrawer}
        onClose={() => setEditDrawer(null)}
        size={680}
        destroyOnHidden
        title={editDrawer?.rule ? '编辑合同发送规则' : '新建合同发送规则'}
        extra={<Space><Button onClick={() => setEditDrawer(null)}>取消</Button><Button type="primary" onClick={saveRule}>保存规则</Button></Space>}
      >
        {ruleError && <Alert type="error" showIcon title={ruleError} style={{ marginBottom: 14 }} />}
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="规则名称" rules={[{ required: true, message: '请填写规则名称' }]}>
            <Input placeholder="如 重庆沐晨-全职研发/数据部-月薪劳动合同" />
          </Form.Item>
          <div className="hr-form-columns">
            <Form.Item name="scene" label="触发场景" rules={[{ required: true }]}>
              <Select options={[{ value: 'ONBOARDING', label: '入职场景（ONBOARDING）' }, { value: 'RENEWAL', label: '续签场景（RENEWAL）' }]} />
            </Form.Item>
            <Form.Item name="priority" label="优先级（数字越小越优先）" rules={[{ required: true }]}>
              <InputNumber min={1} max={9999} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="template_id" label="绑定合同模板（仅已完成可用）" rules={[{ required: true, message: '请选择已发布模板' }]}>
              <Select
                placeholder="请选择模板"
                options={publishedTemplates.map(t => ({ value: t.id, label: `${t.name} (${t.code})` }))}
              />
            </Form.Item>
            <Form.Item name="trigger_mode" label="触发模式（C1）" rules={[{ required: true }]}>
              <Select options={[
                { value: 'MANUAL_CONFIRM', label: 'MANUAL_CONFIRM（预匹配待 HR 确认发）' },
                { value: 'AUTO_DISPATCH', label: 'AUTO_DISPATCH（资料齐全自动发）' },
              ]} />
            </Form.Item>
          </div>
          <Divider orientation="left">多维路由匹配条件（AND 组合，留空代表不限）</Divider>
          <div className="hr-form-columns">
            <Form.Item name="company_ids" label="签约主体公司">
              <Select mode="multiple" allowClear placeholder="不限" options={state.entities.map(e => ({ value: e.company_id, label: e.company_name }))} />
            </Form.Item>
            <Form.Item name="employment_types" label="细分用工类型">
              <Select mode="multiple" allowClear placeholder="不限" options={EMPLOYMENT_TYPE_OPTIONS.map(v => ({ value: v, label: v }))} />
            </Form.Item>
            <Form.Item name="department_ids" label="所属部门（含子部门）">
              <Select mode="multiple" allowClear showSearch optionFilterProp="label" placeholder="不限" options={hrState.departments.map(d => ({ value: d.id, label: d.name }))} />
            </Form.Item>
            <Form.Item name="position_ids" label="指定岗位">
              <Select mode="multiple" allowClear placeholder="不限" options={hrState.positions.map(p => ({ value: p.id, label: p.name }))} />
            </Form.Item>
          </div>
          <Form.Item name="position_keywords_text" label="岗位 / Offer 岗位分类关键词（逗号分隔）">
            <Input placeholder="如 标注，评测，研发" />
          </Form.Item>
          <div className="hr-form-columns">
            <Form.Item name="pay_unit" label="计薪方式">
              <Select options={Object.entries(PAY_UNIT_LABELS).map(([value, label]) => ({ value, label }))} />
            </Form.Item>
            <Form.Item name="is_enabled" label="立即启用" valuePropName="checked">
              <Switch checkedChildren="启用" unCheckedChildren="停用" />
            </Form.Item>
            <Form.Item name="salary_min" label="基数薪资下限（闭区间）">
              <InputNumber min={0} style={{ width: '100%' }} placeholder="留空不限" />
            </Form.Item>
            <Form.Item name="salary_max" label="基数薪资上限（闭区间）">
              <InputNumber min={0} style={{ width: '100%' }} placeholder="留空不限" />
            </Form.Item>
          </div>
        </Form>
      </Drawer>

      {/* Rule Simulation Modal */}
      <Modal
        open={simOpen}
        onCancel={() => setSimOpen(false)}
        width={820}
        title="合同发送规则模拟匹配测试（POST /contract-dispatch-rules/simulate）"
        footer={<Button onClick={() => setSimOpen(false)}>关闭</Button>}
        destroyOnHidden
      >
        <Space wrap style={{ marginBottom: 14 }}>
          <Segmented value={simMode} onChange={setSimMode} options={[{ value: 'person', label: '选现有在职/待入职员工' }, { value: 'manual', label: '自定义条件测试' }]} />
          <Select style={{ width: 150 }} value={simScene} onChange={setSimScene} options={[{ value: 'ONBOARDING', label: '入职场景' }, { value: 'RENEWAL', label: '续签场景' }]} />
          {simMode === 'person' && (
            <Select
              showSearch
              optionFilterProp="label"
              style={{ width: 280 }}
              value={simPersonId}
              onChange={setSimPersonId}
              options={hrState.people.map(p => ({ value: p.id, label: `${p.name} · ${p.employeeNo} · ${p.employeeType}` }))}
            />
          )}
          <Button type="primary" icon={<ExperimentOutlined />} onClick={runSimulation}>执行模拟匹配</Button>
        </Space>

        {simMode === 'manual' && (
          <Card size="small" style={{ marginBottom: 14 }}>
            <div className="hr-form-columns">
              <div>
                <label>签约公司</label>
                <Select style={{ width: '100%' }} value={simManual.company_id} onChange={v => setSimManual({ ...simManual, company_id: v })} options={state.entities.map(e => ({ value: e.company_id, label: e.company_name }))} />
              </div>
              <div>
                <label>用工类型</label>
                <Select style={{ width: '100%' }} value={simManual.employment_type} onChange={v => setSimManual({ ...simManual, employment_type: v })} options={EMPLOYMENT_TYPE_OPTIONS.map(v => ({ value: v, label: v }))} />
              </div>
              <div>
                <label>所属部门</label>
                <Select style={{ width: '100%' }} value={simManual.department_id} onChange={v => setSimManual({ ...simManual, department_id: v })} options={hrState.departments.map(d => ({ value: d.id, label: d.name }))} />
              </div>
              <div>
                <label>岗位名称</label>
                <Input value={simManual.position_name} onChange={e => setSimManual({ ...simManual, position_name: e.target.value })} />
              </div>
              <div>
                <label>计薪方式</label>
                <Select style={{ width: '100%' }} value={simManual.pay_unit} onChange={v => setSimManual({ ...simManual, pay_unit: v })} options={Object.entries(PAY_UNIT_LABELS).map(([value, label]) => ({ value, label }))} />
              </div>
              <div>
                <label>基数薪资（留空模拟薪资未知）</label>
                <InputNumber style={{ width: '100%' }} value={simManual.base_salary} onChange={v => setSimManual({ ...simManual, base_salary: v })} />
              </div>
            </div>
          </Card>
        )}

        {simResult && (
          <>
            <Alert
              type={simResult.res.matched ? 'success' : 'warning'}
              showIcon
              style={{ marginBottom: 12 }}
              title={simResult.res.matched
                ? `命中规则：${simResult.res.rule.name}（优先级 P${simResult.res.rule.priority}）`
                : 'UNMATCHED：未命中任何启用规则（系统绝不静默回退乱发模板）'}
              description={simResult.res.matched
                ? `匹配模板：${simResult.res.template.name}（v${simResult.res.version.version_no}） ｜ 触发模式：${TRIGGER_MODE_LABELS[simResult.res.rule.trigger_mode]} ｜ 上下文：${simResult.ctx.company_name} / ${simResult.ctx.employment_type} / ${simResult.ctx.department_name} / ${PAY_UNIT_LABELS[simResult.ctx.pay_unit] || '未知'} ${simResult.ctx.base_salary ?? '未知'}`
                : '自动触发将置为待处理提示；批量发单预检页将标为「未命中，请手动选模板」。'}
            />
            <div style={{ maxHeight: 320, overflowY: 'auto' }}>
              {simResult.res.trace.map(item => (
                <div key={item.ruleId} className={`cc-trace-card ${item.selected ? 'selected' : ''}`}>
                  <Space style={{ marginBottom: 6 }} wrap>
                    <Tag color="blue">P{item.priority}</Tag>
                    <strong>{item.ruleName}</strong>
                    <Tag>{item.templateName} v{item.versionNo}</Tag>
                    {item.selected ? <Tag color="success">最终命中</Tag> : item.matched ? <Tag color="cyan">命中但优先级较低</Tag> : <Tag color="default">未命中</Tag>}
                  </Space>
                  <div>
                    {item.checks.map((c, idx) => (
                      <div key={idx} style={{ fontSize: 12, color: c.ok ? '#15803d' : '#b91c1c' }}>
                        {c.ok ? '✓' : '✗'} [{c.dim}] {c.detail}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Modal>

      {/* Feishu Offer Approval Compensation Table Preview (TC-04) */}
      <Modal
        open={offerModalOpen}
        onCancel={() => setOfferModalOpen(false)}
        width={1060}
        title="飞书 Offer 审批底表（tblY0I2ZMgD6XbQ8）同步与 P+A+M 清洗核对"
        footer={<Button onClick={() => setOfferModalOpen(false)}>关闭</Button>}
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          title="强门槛约束与清洗规则（TC-04）"
          description="仅当「审批情况 = 通过」才作为薪资依据；P/A/M 中的「/」按 0 清洗并计算转正与试用期 P+A+M 合计及中文财务大写；非数字内容（如「待定」）标记 salary_parse_error 阻断发单；V 仅原文参考不参与合计。"
        />
        <Table
          size="small"
          rowKey="id"
          pagination={false}
          scroll={{ x: 960 }}
          dataSource={offerRows}
          columns={[
            { title: '招聘入职编号', dataIndex: 'recruitmentNo', width: 130 },
            { title: '候选人', dataIndex: 'candidateName', width: 90 },
            { title: '审批情况', dataIndex: 'approvalStatus', width: 95, render: v => <Tag color={v === '通过' ? 'success' : 'default'}>{v}</Tag> },
            { title: '转正 P / A / M', render: (_, r) => `${r.regularP} / ${r.regularA} / ${r.regularM}`, width: 130 },
            { title: '试用期 P / A / M', render: (_, r) => `${r.probationP} / ${r.probationA} / ${r.probationM}`, width: 130 },
            { title: 'V（仅参考）', dataIndex: 'bonusV', width: 110 },
            {
              title: '清洗计算结果',
              render: (_, r) => {
                if (!r.parsed.eligible) return <Tag color="default">忽略（{r.parsed.reason}）</Tag>;
                if (!r.parsed.valid) return <Tag color="error">{r.parsed.errors.join('；')}</Tag>;
                return r.parsed.payUnit === 'DAILY'
                  ? <Tag color="cyan">日薪 {r.parsed.dailyPay} 元/天</Tag>
                  : <span>转正 <strong>{r.parsed.regularTotal}</strong> ｜ 试用 <strong>{r.parsed.probationTotal}</strong>（{r.parsed.probationTotalUpper}）</span>;
              },
            },
          ]}
        />
      </Modal>
    </div>
  );
}

// ===========================================================================
// 3. 签约主体电子签配置（C3 可视化多公司 corpOpenId / 印章 / 连通性校验）
// ===========================================================================

export function SigningEntityConfigTab({ role }) {
  const { state, refresh } = useContractCenter();
  const hr = ['人事', 'HR'].includes(role);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState(null);
  const [error, setError] = React.useState('');
  const [form] = Form.useForm();

  const openModal = entity => {
    setError('');
    setEditing(entity || null);
    form.resetFields();
    if (entity) form.setFieldsValue(entity);
    else form.setFieldsValue({ silent_sign_enabled: false, is_enabled: false });
    setModalOpen(true);
  };

  const save = async () => {
    setError('');
    try {
      const vals = await form.validateFields();
      upsertSigningEntity({ ...vals, id: editing?.id });
      message.success('签约主体电子签配置已保存');
      setModalOpen(false);
      refresh();
    } catch (err) {
      if (err?.message) setError(err.message);
    }
  };

  const runVerify = entity => {
    try {
      const { result } = verifySigningEntity(entity.id);
      if (result.ok) message.success(result.message);
      else message.warning(result.message);
      refresh();
    } catch (err) {
      message.error(err.message);
    }
  };

  const columns = [
    {
      title: '签约主体公司',
      key: 'company',
      width: 230,
      render: (_, r) => (
        <div>
          <strong>{r.company_name}</strong>
          <div className="hr-cell-note">法定代表人：{r.legal_representative || '未填'}</div>
        </div>
      ),
    },
    {
      title: '法大大 corpOpenId / 印章 ID',
      key: 'ids',
      width: 260,
      render: (_, r) => (
        <div style={{ fontSize: 12 }}>
          <div>corpOpenId：<code>{r.fadada_corp_open_id}</code></div>
          <div>公章：<code>{r.default_seal_id}</code></div>
          <div>骑缝章：<code>{r.cross_page_seal_id || '（复用默认公章）'}</code></div>
        </div>
      ),
    },
    {
      title: '企业静默签授权',
      dataIndex: 'silent_sign_enabled',
      width: 130,
      render: v => v ? <Tag color="success">已开通静默签</Tag> : <Tag color="error">未开通（发单拦截）</Tag>,
    },
    {
      title: '注册地址（自动填词）',
      dataIndex: 'registered_address',
      width: 220,
      render: v => v || <Tag color="warning">待补填</Tag>,
    },
    {
      title: '最近连通性校验',
      key: 'verify',
      width: 220,
      render: (_, r) => r.last_verified_at ? (
        <div>
          <Tag color={r.last_verify_result?.ok ? 'success' : 'error'}>{r.last_verify_result?.ok ? '核验通过' : '核验未通过'}</Tag>
          <div className="hr-cell-note">{String(r.last_verified_at).slice(0, 16).replace('T', ' ')}</div>
        </div>
      ) : <Tag>尚未校验</Tag>,
    },
    {
      title: '启停',
      dataIndex: 'is_enabled',
      width: 90,
      render: v => v ? <Badge status="success" text="启用" /> : <Badge status="default" text="停用" />,
    },
    {
      title: '操作',
      fixed: 'right',
      width: 170,
      render: (_, r) => hr ? (
        <Space size={4}>
          <Button type="link" size="small" icon={<SafetyCertificateOutlined />} onClick={() => runVerify(r)}>连通性校验</Button>
          <Button type="link" size="small" onClick={() => openModal(r)}>编辑</Button>
        </Space>
      ) : '只读',
    },
  ];

  return (
    <div className="cc-section">
      <Alert
        type="warning"
        showIcon
        title="多签约主体硬拦截红线（C3）"
        description="子公司在法大大完成企业实名认证与静默签授权后，直接在此录入 corpOpenId、公章/骑缝章 sealId、法定代表人与注册地址并点击「连通性校验」启用。未配置或未授权静默签的主体发单时将硬拦截，严禁回退错盖母公司公章。"
      />
      <Card className="hr-table-card">
        <div className="cc-toolbar">
          <Space><strong>已配置签约主体 {state.entities.length} 家</strong></Space>
          {hr && <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal(null)}>新增签约主体配置</Button>}
        </div>
        <Table rowKey="id" columns={columns} dataSource={state.entities} scroll={{ x: 1200 }} pagination={false} />
      </Card>

      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={save}
        okText="保存配置"
        width={680}
        title={editing ? `编辑签约主体 · ${editing.company_name}` : '新增签约主体电子签配置'}
        destroyOnHidden
      >
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
        <Form form={form} layout="vertical">
          <Form.Item name="company_name" label="签约主体公司名称" rules={[{ required: true, message: '请输入公司全称' }]}>
            <Input placeholder="如 重庆沐晨人工智能科技有限公司" disabled={!!editing} />
          </Form.Item>
          <div className="hr-form-columns">
            <Form.Item name="fadada_corp_open_id" label="法大大 corpOpenId" rules={[{ required: true, message: '请输入 corpOpenId' }]}>
              <Input placeholder="FDD_CORP_..." />
            </Form.Item>
            <Form.Item name="default_seal_id" label="企业公章印章 ID（default_seal_id）" rules={[{ required: true, message: '请输入默认公章 ID' }]}>
              <Input placeholder="SEAL_..." />
            </Form.Item>
            <Form.Item name="cross_page_seal_id" label="企业骑缝章 ID（留空复用默认公章）">
              <Input placeholder="可选" />
            </Form.Item>
            <Form.Item name="legal_representative" label="法定代表人（供给 {{法定代表人}}）">
              <Input />
            </Form.Item>
          </div>
          <Form.Item name="registered_address" label="公司注册地址（供给 {{公司注册地址}}）">
            <Input />
          </Form.Item>
          <div className="hr-form-columns">
            <Form.Item name="contact_phone" label="企业联系电话">
              <Input />
            </Form.Item>
            <div style={{ display: 'flex', gap: 24, alignItems: 'center', paddingTop: 22 }}>
              <Form.Item name="silent_sign_enabled" label="已开通企业静默签" valuePropName="checked" style={{ marginBottom: 0 }}>
                <Switch checkedChildren="已开通" unCheckedChildren="未开通" />
              </Form.Item>
              <Form.Item name="is_enabled" label="启用主体" valuePropName="checked" style={{ marginBottom: 0 }}>
                <Switch checkedChildren="启用" unCheckedChildren="停用" />
              </Form.Item>
            </div>
          </div>
        </Form>
      </Modal>
    </div>
  );
}

// ===========================================================================
// 4. 批次进度追踪抽屉（复用） & 批量发单记录页签
// ===========================================================================

export function BatchProgressPanel({ batchId, role }) {
  const { state, refresh } = useContractCenter();
  const hr = ['人事', 'HR'].includes(role);
  const [statusFilter, setStatusFilter] = React.useState();
  const batch = state.batches.find(b => b.id === batchId);
  if (!batch) return <Empty description="批次不存在" />;

  const counts = getBatchSummaryCounts(batch);
  const items = batch.items.filter(i => !statusFilter || i.item_status === statusFilter);

  const triggerEvent = (itemId, evt, successMsg) => {
    try {
      simulateBatchItemEvent(batch.id, itemId, evt);
      refresh();
      message.success(successMsg);
    } catch (err) {
      message.error(err.message);
    }
  };

  const copySignLink = async item => {
    const url = generateSigningUrl(item.contract_id, item.sign_task_id, item.person_name);
    try {
      await navigator.clipboard?.writeText(url);
      message.success(`已复制 ${item.person_name} 的法大大 H5 催签链接（已写审计日志）`);
    } catch {
      message.info(`催签链接：${url}`);
    }
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }} size={14}>
      <Descriptions size="small" bordered column={3} items={[
        { key: 'id', label: '批次 ID', children: <code>{batch.id}</code> },
        { key: 'entry', label: '发单入口', children: <Tag color="blue">{ENTRY_SOURCE_LABELS[batch.entry_source]}</Tag> },
        { key: 'idem', label: '幂等键', children: <code>{batch.idempotency_key}</code> },
        { key: 'by', label: '发起人', children: batch.created_by },
        { key: 'at', label: '发起时间', children: String(batch.created_at || '').slice(0, 19).replace('T', ' ') },
        { key: 'mode', label: '灰度引擎模式', children: <Tag>{batch.signing_mode || 'hybrid'}</Tag> },
      ]} />

      <div className="hr-mini-stats">
        {[
          ['总人数', counts.total],
          ['已发法大大', counts.dispatched],
          ['已签归档', counts.signed],
          ['待人工核对', counts.needs_review],
          ['已跳过', counts.skipped],
        ].map(([title, value]) => <Card key={title} size="small"><Statistic title={title} value={value} /></Card>)}
      </div>

      <Alert
        type="info"
        showIcon
        title="本地预览事件模拟（法大大与 Celery 队列尚未接真实服务）"
        description="点击行内「模拟签完静默盖章」可演示员工短信签完后企业自动静默盖章+骑缝章归档并推进台账；点击「模拟阶段B超时」可验证 TC-08 立即停止重试转 needs_review 防双发。"
      />

      <Space>
        <Select
          allowClear
          placeholder="按明细状态筛选"
          style={{ width: 200 }}
          value={statusFilter}
          onChange={setStatusFilter}
          options={Object.entries(BATCH_ITEM_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
        />
      </Space>

      <Table
        rowKey="id"
        size="small"
        scroll={{ x: 1080 }}
        pagination={{ pageSize: 8 }}
        dataSource={items}
        columns={[
          { title: '人员', width: 140, render: (_, r) => <><strong>{r.person_name}</strong><div className="hr-cell-note">{r.employee_no}</div></> },
          {
            title: '锁定模板版本',
            width: 210,
            render: (_, r) => r.template_name ? (
              <div>
                <span>{r.template_name}</span>
                <div className="hr-cell-note">
                  <Tag color="blue">v{r.template_version_no}</Tag>
                  {r.cross_page_seal_applied ? <Tag color="red">含骑缝章</Tag> : <Tag>无骑缝章</Tag>}
                </div>
              </div>
            ) : '—',
          },
          {
            title: '实时状态',
            dataIndex: 'item_status',
            width: 175,
            render: s => <Tag color={BATCH_ITEM_TAG_COLOR[s]}>{BATCH_ITEM_STATUS_LABELS[s] || s}</Tag>,
          },
          {
            title: '法大大任务号 / 发射引用',
            width: 200,
            render: (_, r) => r.sign_task_id ? (
              <div style={{ fontSize: 12 }}>
                <div><code>{r.sign_task_id}</code></div>
                <div className="hr-cell-note">ref: {r.launch_reference}</div>
              </div>
            ) : '—',
          },
          { title: '异常 / 跳过原因', dataIndex: 'error_message', render: v => v ? <span style={{ color: '#b91c1c', fontSize: 12 }}>{v}</span> : '—' },
          {
            title: '操作 / 预览模拟',
            fixed: 'right',
            width: 250,
            render: (_, r) => hr ? (
              <Space size={4} wrap>
                {r.item_status === 'SENT_TO_FADADA' && (
                  <>
                    <Button type="link" size="small" onClick={() => triggerEvent(r.id, 'employee_signed_complete', '已模拟员工签署完成 → 企业自动静默盖章并归档 PDF')}>模拟签完静默盖章</Button>
                    <Button type="link" size="small" icon={<CopyOutlined />} onClick={() => copySignLink(r)}>复制催签链接</Button>
                    <Button type="link" danger size="small" onClick={() => triggerEvent(r.id, 'stage_b_timeout', '已触发阶段B超时转 needs_review，停止重试防双发')}>模拟阶段B超时</Button>
                  </>
                )}
                {r.item_status === 'NEEDS_REVIEW' && (
                  <Button type="link" size="small" icon={<SyncOutlined />} onClick={() => triggerEvent(r.id, 'confirm_release_retry', 'HR 核实未重复生成后已手工放行重发')}>核实放行重发</Button>
                )}
                {r.item_status === 'SIGNED' && <Tag color="success">已归档入台账</Tag>}
              </Space>
            ) : '—',
          },
        ]}
      />
    </Space>
  );
}

export function BatchDispatchHistoryTab({ role }) {
  const { state } = useContractCenter();
  const [activeBatchId, setActiveBatchId] = React.useState('');

  const columns = [
    { title: '批次 ID', dataIndex: 'id', width: 160, render: v => <code>{v}</code> },
    { title: '来源入口', dataIndex: 'entry_source', width: 130, render: v => <Tag color="blue">{ENTRY_SOURCE_LABELS[v] || v}</Tag> },
    { title: '选模板方式', dataIndex: 'selection_mode', width: 140, render: v => v === 'UNIFIED_TEMPLATE' ? '统一指定模板' : '按规则预匹配' },
    {
      title: '状态计数',
      key: 'counts',
      render: (_, b) => {
        const c = getBatchSummaryCounts(b);
        return (
          <Space wrap size={4}>
            <Tag>共 {c.total}</Tag>
            {c.dispatched > 0 && <Tag color="blue">待签署 {c.dispatched}</Tag>}
            {c.signed > 0 && <Tag color="success">已签归档 {c.signed}</Tag>}
            {c.needs_review > 0 && <Tag color="warning">待人工核对 {c.needs_review}</Tag>}
            {c.skipped > 0 && <Tag>跳过 {c.skipped}</Tag>}
          </Space>
        );
      },
    },
    { title: '发起人 / 时间', width: 200, render: (_, b) => <>{b.created_by}<div className="hr-cell-note">{String(b.created_at || '').slice(0, 19).replace('T', ' ')}</div></> },
    { title: '操作', width: 120, fixed: 'right', render: (_, b) => <Button type="link" onClick={() => setActiveBatchId(b.id)}>追踪明细</Button> },
  ];

  return (
    <div className="cc-section">
      <Card className="hr-table-card" title={`批量发单历史（${state.batches.length} 批）`}>
        <Table rowKey="id" columns={columns} dataSource={state.batches} scroll={{ x: 960 }} pagination={{ pageSize: 8 }} />
      </Card>

      <Card className="hr-table-card" title={`合同中心操作审计日志（脱敏留痕，共 ${state.audit.length} 条）`}>
        <Table
          size="small"
          rowKey="id"
          pagination={{ pageSize: 6 }}
          dataSource={state.audit}
          columns={[
            { title: '时间', dataIndex: 'at', width: 180, render: v => String(v || '').slice(0, 19).replace('T', ' ') },
            { title: '操作人', dataIndex: 'actor', width: 140 },
            { title: '动作码', dataIndex: 'action', width: 170, render: v => <code>{v}</code> },
            { title: '目标对象', dataIndex: 'target', width: 210 },
            { title: '脱敏摘要（严禁记录身份证/手机号/薪资明文）', dataIndex: 'detail' },
          ]}
        />
      </Card>

      <Drawer
        open={!!activeBatchId}
        onClose={() => setActiveBatchId('')}
        size={1120}
        destroyOnHidden
        title={`批次进度追踪 · ${activeBatchId}`}
      >
        {activeBatchId && <BatchProgressPanel batchId={activeBatchId} role={role} />}
      </Drawer>
    </div>
  );
}
