from setuptools import setup, find_packages

setup(
    name="warehouse_barcode",
    version="0.0.1",
    description="Pick Pack Dispatch Barcode App for ERPNext",
    author="Warehouse Team",
    author_email="admin@example.com",
    packages=find_packages(),
    zip_safe=False,
    include_package_data=True,
    install_requires=["frappe"],
)
