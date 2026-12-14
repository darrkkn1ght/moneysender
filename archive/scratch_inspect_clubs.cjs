const cookie = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0MjkzMjU2MTM0fQ.llA4Zd1G5vwGcjb9OzB6rTtuCos6DqDRF7x7IRryjFo';

async function main() {
  const res = await fetch('https://lagoslife.app/api/clubs?city=lagos', {
    headers: {
      cookie,
      accept: 'application/json',
      'user-agent': 'Mozilla/5.0'
    }
  });

  const data = await res.json().catch(() => ({}));
  console.log('Total Clubs in Lagos:', data.clubs?.length || 0);

  if (data.clubs) {
    data.clubs.slice(0, 15).forEach((c, idx) => {
      console.log(`${idx + 1}. [${c.type}] "${c.name}" - ${c.members} members (Owner: @${c.owner?.username || 'none'}) [ID: ${c.id}]`);
    });
  }
}

main().catch(console.error);

