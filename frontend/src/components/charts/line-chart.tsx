import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'

export function ChannelActivityChart({ data }: { data: Array<{ date: string; whatsapp: number; webchat: number }> }) {
  return (
    <div className="relative">
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={238}>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--chart-border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} minTickGap={12} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} tick={{ fontSize: 10 }} />
            <Tooltip contentStyle={{ backgroundColor: 'var(--chart-surface)', border: '1px solid var(--chart-border)' }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="linear" dataKey="webchat" name="Website chat" stroke="var(--chart-primary)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
            <Line type="linear" dataKey="whatsapp" name="WhatsApp" stroke="var(--chart-accent-stroke)" strokeWidth={2} strokeDasharray="5 3" dot={{ r: 3, fill: 'var(--chart-accent)' }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        <table>
          <caption>Customer activity by day and channel</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Website chat</th><th scope="col">WhatsApp</th></tr></thead>
          <tbody>
            {data.map(({ date, webchat, whatsapp }) => (
              <tr key={date}><th scope="row">{date}</th><td>{webchat}</td><td>{whatsapp}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
