"""
Copy image_url from Prod Firestore jokes to Dev (and optionally Test) Firestore jokes.
Matches jokes by document ID.

Usage:
  python3 copy_joke_images_to_dev.py                # copies prod -> dev
  python3 copy_joke_images_to_dev.py --also-test    # copies prod -> dev and prod -> test
  python3 copy_joke_images_to_dev.py --dry-run      # preview without writing
"""

import sys
import argparse
from google.cloud import firestore

PROD_PROJECT = 'bravo-prod-465323'
DEV_PROJECT  = 'bravo-dev-465400'
TEST_PROJECT = 'bravo-test-465400'
COLLECTION   = 'jokes'


def copy_image_urls(src_project: str, dst_project: str, dry_run: bool = False) -> None:
    print(f"\n{'[DRY RUN] ' if dry_run else ''}Copying {COLLECTION} image_url: {src_project} → {dst_project}")
    src_db = firestore.Client(project=src_project)
    dst_db = firestore.Client(project=dst_project)

    src_docs = {d.id: d.to_dict() for d in src_db.collection(COLLECTION).stream()}
    dst_docs = {d.id: d.to_dict() for d in dst_db.collection(COLLECTION).stream()}

    print(f"  Source: {len(src_docs)} docs, Destination: {len(dst_docs)} docs")

    with_img    = sum(1 for v in src_docs.values() if v.get('image_url'))
    print(f"  Source docs with image_url: {with_img}")

    updates = 0
    skipped = 0
    missing = 0

    batch = dst_db.batch()
    batch_count = 0

    for doc_id, src_data in src_docs.items():
        src_url = (src_data.get('image_url') or '').strip()
        if not src_url:
            continue
        dst_data = dst_docs.get(doc_id)
        if dst_data is None:
            missing += 1
            continue
        dst_url = (dst_data.get('image_url') or '').strip()
        if dst_url == src_url:
            skipped += 1
            continue
        if not dry_run:
            batch.update(dst_db.collection(COLLECTION).document(doc_id), {'image_url': src_url})
            batch_count += 1
            if batch_count >= 400:
                batch.commit()
                batch = dst_db.batch()
                batch_count = 0
        updates += 1

    if not dry_run and batch_count > 0:
        batch.commit()

    print(f"  Updated: {updates}, Already same: {skipped}, Not in dst: {missing}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--also-test', action='store_true', help='Also copy to Test project')
    parser.add_argument('--dry-run',   action='store_true', help='Preview without writing')
    args = parser.parse_args()

    copy_image_urls(PROD_PROJECT, DEV_PROJECT, dry_run=args.dry_run)
    if args.also_test:
        copy_image_urls(PROD_PROJECT, TEST_PROJECT, dry_run=args.dry_run)
    print("\nDone.")


if __name__ == '__main__':
    main()
