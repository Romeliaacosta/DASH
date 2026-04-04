from app.routes.inventory import compute_status

def test_compute_status_out_of_stock():
    assert compute_status(0) == "Out of Stock"

def test_compute_status_low_stock():
    assert compute_status(3) == "Low Stock"

def test_compute_status_in_stock():
    assert compute_status(10) == "In Stock"