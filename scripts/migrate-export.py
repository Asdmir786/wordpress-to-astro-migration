"""Convert the original isolated Sablefern test export and inbox into a versioned fixture."""

import argparse
import hashlib
import json
import re
from pathlib import Path


def convert(runtime: Path) -> dict:
    source = (runtime / 'hosted-export' / 'site.json').read_bytes()
    records = json.loads(source)
    bookings = []
    for post in records:
        if post['post_type'] != 'alder_booking':
            continue
        meta = post['meta']
        reference = post['post_title']
        if not re.fullmatch(r'(?:AH|SF)-[A-F0-9]{12}', reference):
            raise ValueError('Unexpected booking reference')
        email = meta.get('alder_guest_email', '')
        if email and not email.endswith('@example.test'):
            raise ValueError('Only the fictional test export is supported')
        status = meta['alder_notification']
        receipt = None
        if status == 'captured':
            record = json.loads((runtime / 'inbox' / f'{reference}.json').read_text(encoding='utf8'))
            headers = record['rawMail'].split('\n\n', 1)[0]
            subject = re.search(r'^Subject: (.+)$', headers, re.MULTILINE)
            message_id = re.search(r'^Message-ID: (.+)$', headers, re.MULTILINE | re.IGNORECASE)
            if record['reference'] != reference or not subject or reference not in subject[1] or not message_id:
                raise ValueError(f'Unmatched mail receipt for {reference}')
            if record['receivedAt'] != meta['alder_captured_at']:
                raise ValueError(f'Unexpected receipt timestamp for {reference}')
            receipt = dict(capturedAt=record['receivedAt'], subject=subject[1], messageId=message_id[1])
        elif status != 'failed':
            raise ValueError(f'Unsupported mail state for {reference}')
        bookings.append(dict(
            id=post['ID'], reference=reference, state=meta['alder_state'], savedAt=meta['alder_saved_at'],
            event=meta['alder_event'], date=meta['alder_date'], guestCount=int(meta['alder_guest_count']),
            guestName=meta.get('alder_guest_name', ''), guestEmail=email, guestPhone=meta.get('alder_guest_phone', ''),
            notification=status, receipt=receipt,
        ))
    return dict(version=1, sourceSha256=hashlib.sha256(source).hexdigest(),
                pageSlugs=[post['post_name'] for post in records if post['post_type'] == 'page'],
                reservations=bookings)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('runtime', type=Path, help='The original WordPress .runtime directory')
    args = parser.parse_args()
    fixture = convert(args.runtime)
    output = Path(__file__).with_name('migrate-fixture.json')
    output.write_text(json.dumps(fixture, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(f"Exported {len(fixture['reservations'])} reservations to {output.name}")
