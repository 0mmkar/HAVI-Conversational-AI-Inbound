import React, { useState, useMemo } from 'react';
import { Server, Play, Copy, Check, Database, Search } from 'lucide-react';
import { ApiLog, AttributeDef } from '../types';
import { StatusPill, formatDateTime } from './StatusPill';

interface ApiExplorerViewProps {
  apiLogs: ApiLog[];
  attributeDictionary: AttributeDef[];
  onRefresh: () => void;
}

const SAMPLE_CREATE_PAYLOAD = {
  Name: 'Shortage on Frozen Fries: 4 cases missing on ORD-885104',
  ProcessingTypeCode: 'ZCLM',
  ServiceRequestClassificationCode: '4',
  DataOriginTypeCode: 'ZAI',
  ServicePriorityCode: '2',
  ServiceRequestUserLifeCycleStatusCode: 'Z3',
  BuyerPartyID: 'ACC-BK-MID',
  Z_StoreNumber: 'BK-IL-0884',
  BuyerMainContactPartyName: 'Derek Washington',
  Z_CallerANI: '+1-312-555-0194',
  ServiceIssueCategoryID: 'QUAL_CLM',
  IncidentServiceIssueCategoryID: 'SHORT_SHIP_HIGH',
  ObjectServiceIssueCategoryID: 'FROZEN_FRIES',
  CauseServiceIssueCategoryID: 'DC_PICK_ERR',
  Z_RelatedOrderID: 'ORD-885104',
  Z_DeliveryNumber: 'DEL-449315',
  Z_TemperatureZone: 'Frozen (-18°C)',
  Z_FinancialImpactAmount: 320.0,
  Z_CreditMemoRequired: true,
  Z_DetectedIntent: 'report_short_shipment',
  Z_AIConfidenceScore: 96,
  Z_AIResolutionStatus: 'Routed to Expert',
  Z_CustomerSentiment: 'FRUSTRATED',
  Z_CallDurationSec: 138,
  Z_RoutingReason: 'Claim $320 exceeds $250 L1 threshold; AI agent routed to Finance & Claims Team.',
  ServiceRequestTextCollection: [
    {
      TypeCode: '10004',
      FormattedText: 'AI Voice Agent logged shortage claim of 4 cases Thick-Cut Fries ($320.00) for BK-IL-0884.',
    },
  ],
};

export const ApiExplorerView: React.FC<ApiExplorerViewProps> = ({
  apiLogs,
  attributeDictionary,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'playground' | 'dictionary' | 'logs'>('playground');
  const [method, setMethod] = useState<'GET' | 'POST' | 'PATCH'>('POST');
  const [endpoint, setEndpoint] = useState('/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection');
  const [payloadText, setPayloadText] = useState(JSON.stringify(SAMPLE_CREATE_PAYLOAD, null, 2));
  const [responseText, setResponseText] = useState('');
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [attrSearch, setAttrSearch] = useState('');
  const [attrGroup, setAttrGroup] = useState('ALL');

  const groups = useMemo(() => {
    const s = new Set(attributeDictionary.map((a) => a.group));
    return ['ALL', ...Array.from(s)];
  }, [attributeDictionary]);

  const filteredAttrs = useMemo(() => {
    return attributeDictionary.filter((a) => {
      if (attrGroup !== 'ALL' && a.group !== attrGroup) return false;
      if (attrSearch.trim()) {
        const q = attrSearch.toLowerCase();
        return (
          a.odataField.toLowerCase().includes(q) ||
          a.label.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [attributeDictionary, attrGroup, attrSearch]);

  const selectPreset = (preset: 'list' | 'read' | 'create' | 'patch' | 'metadata') => {
    if (preset === 'list') {
      setMethod('GET');
      setEndpoint("/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection?$filter=Z_StoreNumber eq 'MCD-NY-0412'");
      setPayloadText('');
    } else if (preset === 'read') {
      setMethod('GET');
      setEndpoint("/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection('SR-100482')");
      setPayloadText('');
    } else if (preset === 'create') {
      setMethod('POST');
      setEndpoint('/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection');
      setPayloadText(JSON.stringify(SAMPLE_CREATE_PAYLOAD, null, 2));
    } else if (preset === 'patch') {
      setMethod('PATCH');
      setEndpoint("/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection('SR-100483')");
      setPayloadText(
        JSON.stringify(
          {
            ServiceRequestUserLifeCycleStatusCode: 'Z7',
            ServiceRequestLifeCycleStatusCode: '4',
            NewInteractionText: 'AI Voice Agent confirmed truck arrived at BK-IL-0884. Ticket marked resolved.',
          },
          null,
          2
        )
      );
    } else {
      setMethod('GET');
      setEndpoint('/sap/c4c/odata/v1/c4codataapi/$metadata');
      setPayloadText('');
    }
  };

  const executeRequest = async () => {
    setRunning(true);
    try {
      const opts: RequestInit = {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-caller-agent': 'API-Playground-POC',
        },
      };
      if (method !== 'GET' && payloadText.trim()) {
        opts.body = payloadText;
      }
      const res = await fetch(endpoint, opts);
      setResponseStatus(res.status);
      const text = await res.text();
      try {
        setResponseText(JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        setResponseText(text);
      }
      onRefresh();
    } catch (err) {
      setResponseStatus(500);
      setResponseText(String(err));
    } finally {
      setRunning(false);
    }
  };

  const curlSnippet =
    method === 'GET'
      ? `curl -s "http://localhost:4000${endpoint}"`
      : `curl -X ${method} "http://localhost:4000${endpoint}" \\\n  -H "Content-Type: application/json" \\\n  -H "x-caller-agent: HAVI-Voice-AI" \\\n  -d '${payloadText.replace(/\n/g, ' ')}'`;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#D9D9D9] rounded p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Server className="w-5 h-5 text-[#0A6ED1]" />
            <h1 className="text-[16px] font-semibold text-[#32363A]">
              SAP C4C OData API Playground & Complete Attribute Dictionary
            </h1>
          </div>
          <p className="text-[12px] text-[#6A6D70] mt-0.5">
            Connect your AI Calling Agent directly to <code className="bg-[#EFF4F9] px-1.5 py-0.5 rounded font-mono text-[#0854A0]">http://localhost:4000/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection</code> to Read, Create, and Update Service Requests live during your POC demo.
          </p>
        </div>

        <div className="flex gap-1 bg-[#EFF4F9] p-1 rounded border border-[#D9D9D9]">
          {[
            { id: 'playground', label: 'OData API Playground' },
            { id: 'dictionary', label: `Attribute Dictionary (${attributeDictionary.length})` },
            { id: 'logs', label: `Live Request Logs (${apiLogs.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as 'playground' | 'dictionary' | 'logs')}
              className={`px-3 py-1.5 rounded text-[12px] font-medium cursor-pointer ${
                subTab === t.id ? 'bg-white text-[#0A6ED1] shadow-xs' : 'text-[#515559] hover:text-[#32363A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'playground' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 bg-white border border-[#D9D9D9] rounded p-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <span className="text-[11px] font-semibold text-[#6A6D70] mr-1 self-center">Presets:</span>
              <button onClick={() => selectPreset('create')} className="px-2 py-1 text-[11px] bg-[#E5F3E8] text-[#107E3E] rounded font-medium cursor-pointer">
                POST Create SR
              </button>
              <button onClick={() => selectPreset('list')} className="px-2 py-1 text-[11px] bg-[#EBF4FD] text-[#0A6ED1] rounded font-medium cursor-pointer">
                GET Filter by Store
              </button>
              <button onClick={() => selectPreset('read')} className="px-2 py-1 text-[11px] bg-[#EBF4FD] text-[#0A6ED1] rounded font-medium cursor-pointer">
                GET Read SR-100482
              </button>
              <button onClick={() => selectPreset('patch')} className="px-2 py-1 text-[11px] bg-[#FEF3E6] text-[#C65A00] rounded font-medium cursor-pointer">
                PATCH Update SR
              </button>
              <button onClick={() => selectPreset('metadata')} className="px-2 py-1 text-[11px] bg-[#F2F4F7] text-[#32363A] rounded font-medium cursor-pointer">
                GET $metadata XML
              </button>
            </div>

            <div className="flex gap-2">
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as 'GET' | 'POST' | 'PATCH')}
                className="font-mono text-[12px] font-semibold border border-[#C6CDD4] rounded px-2.5 py-1.5 bg-white"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PATCH">PATCH</option>
              </select>
              <input
                type="text"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                className="flex-1 font-mono text-[12px] border border-[#C6CDD4] rounded px-2.5 py-1.5"
              />
              <button
                onClick={executeRequest}
                disabled={running}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A6ED1] hover:bg-[#0854A0] text-white rounded text-[12px] font-medium cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {running ? 'Sending...' : 'Send'}
              </button>
            </div>

            {method !== 'GET' && (
              <div>
                <label className="block text-[11px] font-semibold text-[#515559] mb-1">Request Body (JSON)</label>
                <textarea
                  rows={14}
                  value={payloadText}
                  onChange={(e) => setPayloadText(e.target.value)}
                  className="w-full font-mono text-[11px] border border-[#C6CDD4] rounded p-2.5 bg-[#FAFCFE]"
                />
              </div>
            )}

            <div className="pt-2 border-t border-[#EBEEF2]">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-[#515559]">cURL Command for Your AI Calling Agent</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(curlSnippet);
                    setCopiedCurl(true);
                    setTimeout(() => setCopiedCurl(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[#0A6ED1] hover:underline cursor-pointer"
                >
                  {copiedCurl ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedCurl ? 'Copied' : 'Copy cURL'}
                </button>
              </div>
              <pre className="text-[10px] font-mono bg-[#F2F4F7] p-2 rounded overflow-x-auto text-[#32363A]">
                {curlSnippet}
              </pre>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-[#D9D9D9] rounded p-4 flex flex-col">
            <div className="flex items-center justify-between border-b border-[#EBEEF2] pb-2 mb-3">
              <span className="text-[13px] font-semibold text-[#32363A]">Live OData Response</span>
              {responseStatus !== null && (
                <StatusPill
                  label={`HTTP ${responseStatus}`}
                  semantic={responseStatus >= 200 && responseStatus < 300 ? 'positive' : 'negative'}
                />
              )}
            </div>
            <pre className="flex-1 text-[11px] font-mono bg-[#1E293B] text-[#E2E8F0] p-3 rounded overflow-auto max-h-[500px] min-h-[300px]">
              {responseText || '// Click "Send" to execute the SAP C4C OData request against the live local backend...'}
            </pre>
          </div>
        </div>
      )}

      {subTab === 'dictionary' && (
        <div className="bg-white border border-[#D9D9D9] rounded p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#0A6ED1]" />
              <h2 className="text-[14px] font-semibold text-[#32363A]">
                Exhaustive SAP C4C + HAVI Attribute Catalog ({filteredAttrs.length} attributes)
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6A6D70] absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={attrSearch}
                  onChange={(e) => setAttrSearch(e.target.value)}
                  placeholder="Search field or description..."
                  className="pl-8 pr-3 py-1 text-[12px] border border-[#C6CDD4] rounded"
                />
              </div>
              <select
                value={attrGroup}
                onChange={(e) => setAttrGroup(e.target.value)}
                className="text-[12px] border border-[#C6CDD4] rounded px-2 py-1 bg-white"
              >
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g === 'ALL' ? 'All Field Groups' : g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#F2F4F7] border-b border-[#D9D9D9] text-[11px] text-[#515559] uppercase">
                  <th className="py-2 px-3">OData Property Name</th>
                  <th className="py-2 px-3">UI Label</th>
                  <th className="py-2 px-3">Group</th>
                  <th className="py-2 px-3">EDM Type</th>
                  <th className="py-2 px-3">UI Facet</th>
                  <th className="py-2 px-3">AI Agent Access</th>
                  <th className="py-2 px-3">Purpose & Business Rules</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBEEF2]">
                {filteredAttrs.map((a) => (
                  <tr key={a.odataField} className="hover:bg-[#F8FAFC]">
                    <td className="py-2 px-3 font-mono font-semibold text-[#0A6ED1] whitespace-nowrap">{a.odataField}</td>
                    <td className="py-2 px-3 font-medium text-[#32363A] whitespace-nowrap">{a.label}</td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <StatusPill
                        label={a.group}
                        semantic={a.group.includes('Z_KUT') ? 'warning' : a.group.includes('AI') ? 'positive' : 'info'}
                      />
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] text-[#6A6D70] whitespace-nowrap">{a.type}</td>
                    <td className="py-2 px-3 text-[11px] whitespace-nowrap">{a.uiFacet}</td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <StatusPill label={a.aiAccess} semantic={a.aiAccess.includes('Write') ? 'positive' : 'neutral'} />
                    </td>
                    <td className="py-2 px-3 text-[11px] text-[#515559]">{a.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'logs' && (
        <div className="bg-white border border-[#D9D9D9] rounded overflow-hidden">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="bg-[#F2F4F7] border-b border-[#D9D9D9] text-[11px] text-[#515559] uppercase">
                <th className="py-2 px-3">Timestamp</th>
                <th className="py-2 px-3">Method</th>
                <th className="py-2 px-3">HTTP</th>
                <th className="py-2 px-3">Caller / Agent</th>
                <th className="py-2 px-3">Endpoint Path</th>
                <th className="py-2 px-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBEEF2]">
              {apiLogs.map((l) => (
                <tr key={l.ID}>
                  <td className="py-2 px-3 text-[11px] text-[#6A6D70] whitespace-nowrap">{formatDateTime(l.Timestamp)}</td>
                  <td className="py-2 px-3 font-mono font-semibold">{l.Method}</td>
                  <td className="py-2 px-3 font-mono">{l.Status}</td>
                  <td className="py-2 px-3 font-medium">{l.Actor}</td>
                  <td className="py-2 px-3 font-mono text-[11px] text-[#0A6ED1] max-w-[300px] truncate">{l.Path}</td>
                  <td className="py-2 px-3 text-[11px]">{l.Summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
