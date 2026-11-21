"""${message}                           #descrizione passata con 'alembic revision -m"..."'

Revision ID: ${up_revision}             #codice univoco assegnato alla migrazione
Revises: ${down_revision | comma,n}     #codice della migrazione precedente
Create Date: ${create_date}             #data e ora di creazione del file

"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
${imports if imports else ""}

revision: str = ${repr(up_revision)}                                    #id revisione corrente
down_revision: Union[str, None] = ${repr(down_revision)}                #id revisione padre
branch_labels: Union[str, Sequence[str], None] = ${repr(branch_labels)} #etichette eventuali rami paralleli
depends_on: Union[str, Sequence[str], None] = ${repr(depends_on)}       #dipendenze esplicite da altre revisioni


def upgrade() -> None:
    """Applica le modifiche al database (eseguita con `alembic upgrade head`)."""
    ${upgrades if upgrades else "pass"}


def downgrade() -> None:
    """Annulla le modifiche al database (eseguita con `alembic downgrade -1`)."""
    ${downgrades if downgrades else "pass"}