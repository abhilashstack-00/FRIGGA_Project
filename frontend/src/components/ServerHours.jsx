// A bar for each server. It is a real table, so every number can also be read as text.
export function ServerHours({ servers }) {
  const most = servers[0].hours; // the API puts the busiest server first
  return (
    <table className="server-hours">
      <thead>
        <tr>
          <th scope="col">Server</th>
          <th scope="col">Hours used</th>
          <th scope="col">Bookings</th>
        </tr>
      </thead>
      <tbody>
        {servers.map((server) => (
          <tr key={server.id}>
            <th scope="row">{server.name}{!server.isActive && ' (removed)'}</th>
            <td>
              {/* The 4rem keep space for the number at the end of the longest bar. */}
              <span className="bar" style={{ width: `calc((100% - 4rem) * ${server.hours / most})` }} />
              {server.hours.toLocaleString('en-IN')}
            </td>
            <td>{server.bookings.toLocaleString('en-IN')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
