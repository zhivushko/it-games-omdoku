from pathlib import Path
from typing import Any, Optional

import pandas as pd
from sqlalchemy.orm import Session

from app.models.database import get_data_dir
from app.models.models import Company, RatingWeights


def parse_omsk_companies_from_csv(csv_path: Optional[Path | str] = None) -> list[dict[str, Any]]:
    """
    Parse Приложение 2.csv (cp1251, ';') and filter active accredited IT companies
    of Omsk Oblast (INN starting with '55' or Region containing 'омск') with Status == 'Действует'.
    """
    path = Path(csv_path) if csv_path else get_data_dir() / "Приложение 2.csv"
    if not path.exists():
        raise FileNotFoundError(f"CSV file not found: {path}")

    df = pd.read_csv(
        path,
        sep=";",
        encoding="cp1251",
        dtype=str,
        keep_default_na=False,
    )

    if df.empty:
        return []

    df.columns = [str(col).strip() for col in df.columns]

    inn_col = "INN" if "INN" in df.columns else "inn"
    name_col = "Name_Organization" if "Name_Organization" in df.columns else "name"
    status_col = "Status" if "Status" in df.columns else "accreditation_status"
    region_col = next((c for c in df.columns if c.lower() in {"region", "регион"}), None)

    inns = df[inn_col].astype(str).str.strip()
    statuses = df[status_col].astype(str).str.strip()
    names = df[name_col].astype(str).str.strip()

    is_omsk = inns.str.startswith("55")
    if region_col is not None:
        regions = df[region_col].astype(str).str.strip()
        is_omsk = is_omsk | regions.str.lower().str.contains("омск", na=False)
    else:
        regions = pd.Series(["Омская область"] * len(df), index=df.index)

    is_active = statuses == "Действует"
    filtered = df[is_omsk & is_active].copy()
    filtered["_inn"] = inns[is_omsk & is_active]
    filtered["_name"] = names[is_omsk & is_active]
    filtered["_status"] = statuses[is_omsk & is_active]
    filtered["_region"] = regions[is_omsk & is_active].replace("", "Омская область")

    # Deduplicate by INN keeping first occurrence
    filtered = filtered[filtered["_inn"] != ""].drop_duplicates(subset=["_inn"], keep="first")

    companies: list[dict[str, Any]] = []
    for _, row in filtered.iterrows():
        companies.append(
            {
                "inn": row["_inn"],
                "name": row["_name"],
                "region": row["_region"] or "Омская область",
                "accreditation_status": row["_status"],
            }
        )
    return companies


def ensure_default_rating_weights(db: Session) -> RatingWeights:
    """Create default rating_weights row (id=1) if missing."""
    weights = db.query(RatingWeights).first()
    if weights is None:
        weights = RatingWeights(
            w_total_events=0.2,
            w_last_year_events=0.25,
            w_total_days=0.15,
            w_last_year_days=0.2,
            w_unique_audiences=0.2,
        )
        db.add(weights)
        db.commit()
        db.refresh(weights)
    return weights


def sync_companies_from_csv(
    db: Session,
    csv_path: Optional[Path | str] = None,
) -> dict[str, int]:
    """
    Synchronize accredited Omsk IT companies from Приложение 2.csv without duplicates.
    Preserves existing rating_score on updates.
    """
    ensure_default_rating_weights(db)
    parsed = parse_omsk_companies_from_csv(csv_path=csv_path)

    existing_by_inn: dict[str, Company] = {
        c.inn: c for c in db.query(Company).all()
    }

    created = 0
    updated = 0
    for item in parsed:
        existing = existing_by_inn.get(item["inn"])
        if existing is None:
            company = Company(
                inn=item["inn"],
                name=item["name"],
                region=item["region"],
                accreditation_status=item["accreditation_status"],
                rating_score=0.0,
            )
            db.add(company)
            existing_by_inn[item["inn"]] = company
            created += 1
        else:
            changed = False
            if existing.name != item["name"]:
                existing.name = item["name"]
                changed = True
            if existing.region != item["region"]:
                existing.region = item["region"]
                changed = True
            if existing.accreditation_status != item["accreditation_status"]:
                existing.accreditation_status = item["accreditation_status"]
                changed = True
            if changed:
                updated += 1

    if created or updated:
        db.commit()

    return {
        "created": created,
        "updated": updated,
        "total_active_omsk": len(parsed),
    }
