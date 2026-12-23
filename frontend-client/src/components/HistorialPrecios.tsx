import { useEffect, useState } from "react";
import { useTranslation } from 'react-i18next';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { getHistorialPrecios } from "../api/gasolineras";

interface HistorialPreciosProps {
  ideess: string;
}

interface RegistroHistorico {
  fecha: string;
  precios?: Record<string, string | number | null | undefined>;
  p95?: number | string | null;
  p98?: number | string | null;
  pa?: number | string | null;
  pb?: number | string | null;
  pp?: number | string | null;
  p95p?: number | string | null;
  pdr?: number | string | null;
  [key: string]: unknown;
}

interface DatosGrafico {
  fecha: string;
  fechaFormateada: string;
  gasolina95?: number;
  gasolina98?: number;
  gasoleoA?: number;
  gasoleoB?: number;
  gasoleoPremium?: number;
}

const parsePrecio = (precio?: string | number | null): number | undefined => {
  if (precio === null || precio === undefined || precio === "") return undefined;
  const raw = String(precio);
  const num = Number.parseFloat(raw.replace(",", "."));
  return Number.isNaN(num) || num === 0 ? undefined : num;
};

const getPrecio = (registro: RegistroHistorico, keys: string[], fallbackFields: string[] = []): number | undefined => {
  const precios = registro.precios ?? {};
  for (const key of keys) {
    if (precios[key] !== undefined && precios[key] !== null && precios[key] !== "") {
      return parsePrecio(precios[key] as string | number);
    }
  }

  for (const field of fallbackFields) {
    const value = registro[field] as string | number | null | undefined;
    if (value !== undefined && value !== null && value !== "") {
      return parsePrecio(value);
    }
  }

  return undefined;
};

const formatearFecha = (isoString: string): string => {
  const fecha = new Date(isoString);
  return fecha.toLocaleDateString("es-ES", { day: "2-digit", month: "short" });
};

const formatTooltipValue = (value: number | string | ReadonlyArray<number | string> | undefined): [string, string] => {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = typeof raw === "number" ? raw : Number.parseFloat(String(raw ?? "").replace(",", "."));
  const amount = Number.isFinite(parsed) ? parsed.toFixed(3) : "";
  return [`${amount} €/L`, ""];
};

export default function HistorialPrecios({ ideess }: Readonly<HistorialPreciosProps>) {
  const { t } = useTranslation();
  const [datos, setDatos] = useState<DatosGrafico[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [dias, setDias] = useState(30);
  const [combustibleVisible, setCombustibleVisible] = useState({
    gasolina95: true,
    gasolina98: true,
    gasoleoA: true,
    gasoleoB: false,
    gasoleoPremium: false,
  });

  useEffect(() => {
    const cargarHistorial = async () => {
      setLoading(true);
      setError(false);
      
      const resultado = await getHistorialPrecios(ideess, dias);
      
      const historial = Array.isArray(resultado?.historial) ? resultado.historial : [];
      const registros = Number(resultado?.registros ?? historial.length ?? 0);
      if (!resultado || registros === 0) {
        setError(true);
        setLoading(false);
        return;
      }

      // Transformar datos para el gráfico
      const datosTransformados: DatosGrafico[] = historial.map((registro: RegistroHistorico) => ({
        fecha: registro.fecha,
        fechaFormateada: formatearFecha(registro.fecha),
        gasolina95: getPrecio(registro, ["Gasolina 95 E5", "Gasoleo 95 E5"], ["p95"]),
        gasolina98: getPrecio(registro, ["Gasolina 98 E5", "Gasoleo 98 E5"], ["p98"]),
        gasoleoA: getPrecio(registro, ["Gasóleo A", "Gasoleo A"], ["pa"]),
        gasoleoB: getPrecio(registro, ["Gasóleo B", "Gasoleo B"], ["pb"]),
        gasoleoPremium: getPrecio(registro, ["Gasóleo Premium", "Gasoleo Premium"], ["pp"]),
      }));

      setDatos(datosTransformados);
      setLoading(false);
    };

    void cargarHistorial();
  }, [ideess, dias]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h2 className="text-xl font-bold text-gray-800 mb-5 flex items-center gap-2">
          <svg className="w-5 h-5 text-(--color-primary)" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          {t('history.title')}
        </h2>
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-(--color-primary) border-t-transparent mb-2"></div>
            <p className="text-gray-500 text-sm">{t('history.loadingHistory')}</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h2 className="text-xl font-bold text-gray-800 mb-5 flex items-center gap-2">
          <svg className="w-5 h-5 text-(--color-primary)" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          {t('history.title')}
        </h2>
        <div className="flex flex-col items-center py-8 text-center">
          <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center mb-4">
            <svg className="w-7 h-7 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <p className="text-gray-700 font-medium mb-1">{t('history.noData', { defaultValue: 'Sin datos históricos aún' })}</p>
          <p className="text-gray-500 text-sm max-w-xs">
            {t('history.noDataDescription', { defaultValue: 'Los precios se van registrando cada día. Vuelve en unos días para ver la evolución del precio.' })}
          </p>
          <div className="flex gap-2 mt-5">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                onClick={() => { setDias(d); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  dias === d ? "bg-(--color-primary) text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {d} {t('history.days')}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-lg p-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2 mb-4 md:mb-0">
          <svg className="w-5 h-5 text-(--color-primary)" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          {t('history.title')}
        </h2>
        
        {/* Selector de período */}
        <div className="flex gap-2">
          {[7, 30, 90, 180].map((d) => (
            <button
              key={d}
              onClick={() => setDias(d)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                dias === d
                  ? "bg-(--color-primary) text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {d} {t('history.days')}
            </button>
          ))}
        </div>
      </div>

      {/* Leyenda interactiva */}
      <div className="flex flex-wrap gap-3 mb-6">
        {[
          { key: "gasolina95" as const, label: t('fuel.gasoline95'), color: "#22c55e" },
          { key: "gasolina98" as const, label: t('fuel.gasoline98'), color: "#10b981" },
          { key: "gasoleoA" as const, label: t('fuel.dieselA'), color: "#3b82f6" },
          { key: "gasoleoB" as const, label: t('fuel.dieselB'), color: "#6366f1" },
          { key: "gasoleoPremium" as const, label: t('fuel.dieselPremium'), color: "#8b5cf6" },
        ].map(({ key, label, color }) => (
          <button
            key={key}
            onClick={() => setCombustibleVisible(prev => ({ ...prev, [key]: !prev[key] }))}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-all ${
              combustibleVisible[key]
                ? "bg-gray-100 text-gray-800"
                : "bg-gray-50 text-gray-500 opacity-50"
            }`}
          >
            <span
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: combustibleVisible[key] ? color : "#d1d5db" }}
            ></span>
            {label}
          </button>
        ))}
      </div>

      {/* Gráfico */}
      <ResponsiveContainer width="100%" height={400}>
        <LineChart data={datos} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis
            dataKey="fechaFormateada"
            tick={{ fontSize: 12, fill: "#6b7280" }}
            tickLine={{ stroke: "#e5e7eb" }}
          />
          <YAxis
            tick={{ fontSize: 12, fill: "#6b7280" }}
            tickLine={{ stroke: "#e5e7eb" }}
            domain={["auto", "auto"]}
            label={{ value: t('history.priceLabel'), angle: -90, position: "insideLeft", style: { fontSize: 12, fill: "#6b7280" } }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "white",
              border: "1px solid #e5e7eb",
              borderRadius: "8px",
              padding: "12px",
            }}
            formatter={formatTooltipValue}
            labelFormatter={(label) => `${t('history.dateLabel')}: ${label}`}
          />
          <Legend
            wrapperStyle={{ fontSize: "14px", paddingTop: "20px" }}
            iconType="line"
          />
          
          {combustibleVisible.gasolina95 && (
            <Line
              type="monotone"
              dataKey="gasolina95"
              stroke="#22c55e"
              strokeWidth={2}
              name="Gasolina 95 E5"
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          )}
          {combustibleVisible.gasolina98 && (
            <Line
              type="monotone"
              dataKey="gasolina98"
              stroke="#10b981"
              strokeWidth={2}
              name="Gasolina 98 E5"
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          )}
          {combustibleVisible.gasoleoA && (
            <Line
              type="monotone"
              dataKey="gasoleoA"
              stroke="#3b82f6"
              strokeWidth={2}
              name="Gasóleo A"
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          )}
          {combustibleVisible.gasoleoB && (
            <Line
              type="monotone"
              dataKey="gasoleoB"
              stroke="#6366f1"
              strokeWidth={2}
              name="Gasóleo B"
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          )}
          {combustibleVisible.gasoleoPremium && (
            <Line
              type="monotone"
              dataKey="gasoleoPremium"
              stroke="#8b5cf6"
              strokeWidth={2}
              name="Gasóleo Premium"
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          )}
        </LineChart>
      </ResponsiveContainer>

      {/* Estadísticas */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-gray-200">
        {datos.length > 0 && (
          <>
            <div className="text-center">
              <p className="text-xs text-gray-500 mb-1">{t('history.records')}</p>
              <p className="text-xl font-bold text-gray-800">{datos.length}</p>
            </div>
            {combustibleVisible.gasolina95 && datos.some(d => d.gasolina95) && (
              <div className="text-center">
                <p className="text-xs text-gray-500 mb-1">{t('history.averageGasoline95')}</p>
                <p className="text-xl font-bold text-green-600">
                  {(datos.reduce((sum, d) => sum + (d.gasolina95 || 0), 0) / datos.filter(d => d.gasolina95).length).toFixed(3)} €
                </p>
              </div>
            )}
            {combustibleVisible.gasoleoA && datos.some(d => d.gasoleoA) && (
              <div className="text-center">
                <p className="text-xs text-gray-500 mb-1">{t('history.averageDieselA')}</p>
                <p className="text-xl font-bold text-blue-600">
                  {(datos.reduce((sum, d) => sum + (d.gasoleoA || 0), 0) / datos.filter(d => d.gasoleoA).length).toFixed(3)} €
                </p>
              </div>
            )}
            <div className="text-center">
              <p className="text-xs text-gray-500 mb-1">{t('history.period')}</p>
              <p className="text-xl font-bold text-gray-800">{dias} {t('history.days')}</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
